/**
 * Middle office logic (review MOO-1, AO-2; PRD §4.1). Pure functions: exposure per credit request, verification state and the
 * CMO / MOO gate statuses. Thresholds are passed in (read from the business rules `middle-office.*` by the callers).
 */
import type { Application, Collateral, Facility, PerfectionStatus } from "@/lib/data/types";
import type { RoleId } from "@/lib/rbac/roles";
import { facilityExposure } from "@/modules/collateral/logic";

export type UtilisationLevel = "Within limit" | "Near limit" | "Over limit";
export type ExposureStamp = { status: "Verified" | "Queried"; by: string; byId: string; at: string; exposureNgn: number; limitNgn: number; note: string };
export type ExposureState = "Verified" | "Queried" | "Stale" | "Not verified";
export type ExposureRules = { warnPct: number; breachPct: number; staleDays: number };

export type ExposureRow = {
  applicationId: string;
  obligorId: string;
  requestAmount: number;
  existingNgn: number;
  exposureNgn: number;
  limitNgn: number;
  utilisationPct: number;
  level: UtilisationLevel;
  stamp: ExposureStamp | null;
  state: ExposureState;
};

export function utilisationLevel(pct: number, r: Pick<ExposureRules, "warnPct" | "breachPct">): UtilisationLevel {
  return pct >= r.breachPct ? "Over limit" : pct >= r.warnPct ? "Near limit" : "Within limit";
}

const live = (f: Facility) => f.status !== "Closed" && f.status !== "Written off";

/** Exposure the request would create: the obligor's live exposure (excluding facilities already booked for this request) plus the request. */
export function exposureRow(app: Application, facilities: Facility[], limitNgn: number, stamp: ExposureStamp | null, rules: ExposureRules, now: Date): ExposureRow {
  const existingNgn = facilities.filter((f) => f.obligorId === app.obligorId && live(f) && f.applicationId !== app.id).reduce((s, f) => s + facilityExposure(f), 0);
  const exposureNgn = existingNgn + app.amount;
  const utilisationPct = limitNgn > 0 ? (exposureNgn / limitNgn) * 100 : 0;
  const ageDays = stamp ? (now.getTime() - new Date(stamp.at).getTime()) / 86_400_000 : Infinity;
  const state: ExposureState = !stamp ? "Not verified" : stamp.exposureNgn !== exposureNgn || stamp.limitNgn !== limitNgn || ageDays > rules.staleDays ? "Stale" : stamp.status;
  return { applicationId: app.id, obligorId: app.obligorId, requestAmount: app.amount, existingNgn, exposureNgn, limitNgn, utilisationPct, level: utilisationLevel(utilisationPct, rules), stamp, state };
}

/* ---------------- CMO / MOO gates (AO-2) ---------------- */

export type CmoStatus = "Not required" | "In progress" | "Defect" | "Cleared";
export type MooStatus = "Pending" | "Queried" | "Cleared";
export type SitsWith = "Analyst" | "Middle office" | "Collateral management" | "Legal";
export type VerificationStatus = "Verified" | "Pending" | "Queried";

export type GateItem = { id: string; perfection: PerfectionStatus; verification: VerificationStatus };
export type Gate = { cmo: CmoStatus; moo: MooStatus; sitsWith: SitsWith; reasons: string[] };

/** Perfection steps owned by Legal (search, documentation, defect); Collateral management owns the rest. */
const legalSteps: PerfectionStatus[] = ["Search in progress", "Documentation", "Defective"];

/**
 * Gate statuses derived from existing data. CMO: perfection of every pledged item. MOO: independent valuation verification of
 * every pledged item plus the request's exposure verification. "Sits with": Legal while a security is in search /
 * documentation / defect, then Collateral management (registration, queried valuation), then Middle office, else the analyst.
 */
export function gateFor(items: GateItem[], exposure: ExposureState): Gate {
  const reasons: string[] = [];
  const cmo: CmoStatus = items.length === 0 ? "Not required" : items.some((i) => i.perfection === "Defective") ? "Defect" : items.every((i) => i.perfection === "Perfected") ? "Cleared" : "In progress";
  const valuationQueried = items.some((i) => i.verification === "Queried");
  const valuationOk = items.every((i) => i.verification === "Verified");
  const exposureOk = exposure === "Verified";
  const moo: MooStatus = valuationQueried || exposure === "Queried" ? "Queried" : valuationOk && exposureOk ? "Cleared" : "Pending";
  if (cmo === "Defect") reasons.push("Perfection defect reported");
  else if (cmo === "In progress") reasons.push(`${items.filter((i) => i.perfection !== "Perfected").length} security item(s) not yet perfected`);
  if (valuationQueried) reasons.push("Valuation queried by Middle office");
  else if (!valuationOk) reasons.push("Valuation awaiting independent verification");
  if (exposure === "Queried") reasons.push("Exposure queried by Middle office");
  else if (!exposureOk) reasons.push(exposure === "Stale" ? "Exposure verification stale" : "Exposure not yet verified");
  const sitsWith: SitsWith = items.some((i) => legalSteps.includes(i.perfection)) ? "Legal" : cmo === "In progress" || valuationQueried ? "Collateral management" : moo !== "Cleared" ? "Middle office" : "Analyst";
  return { cmo, moo, sitsWith, reasons };
}

export type GateRow = { app: Application; obligorName: string; gate: Gate; exposure: ExposureRow };

/** Which gate rows a role sees: account officers / BDMs their own open requests; CMO and MOO their office's open gates; others all. */
export function gateScope(rows: GateRow[], roleId: RoleId | undefined, userId: string | undefined): GateRow[] {
  switch (roleId) {
    case "account-officer":
    case "bdm":
      return rows.filter((r) => r.app.createdById === userId);
    case "collateral-officer":
      return rows.filter((r) => r.gate.cmo !== "Cleared" && r.gate.cmo !== "Not required");
    case "middle-office-officer":
      return rows.filter((r) => r.gate.moo !== "Cleared");
    default:
      return rows;
  }
}

export function itemsOf(app: Application, collateral: Collateral[], verification: (id: string) => VerificationStatus): GateItem[] {
  return collateral.filter((c) => app.collateralIds.includes(c.id)).map((c) => ({ id: c.id, perfection: c.perfection, verification: verification(c.id) }));
}

/* ---------------- Onboarding register ---------------- */

export type OnboardingKind = "Market trader" | "IDF company" | "PO-finance company";
export type OnboardingStatus = "Submitted" | "KYC verified" | "Approved" | "Rejected";
export const onboardingKinds: OnboardingKind[] = ["Market trader", "IDF company", "PO-finance company"];
export const onboardingTones = { Submitted: "info", "KYC verified": "accent", Approved: "success", Rejected: "danger" } as const;

/** Next status in the onboarding path; null when closed. */
export function nextOnboardingStatus(s: OnboardingStatus): OnboardingStatus | null {
  return s === "Submitted" ? "KYC verified" : s === "KYC verified" ? "Approved" : null;
}
