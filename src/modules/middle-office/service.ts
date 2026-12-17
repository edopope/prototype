"use client";

/**
 * Middle office commands (review MOO-1, E4). Every command: permission check (module access `middle-office: edit`), hook
 * points, store update, audit entry, domain event and notification. BACKEND SEAM: each function becomes an API command.
 */
import { newId } from "@/lib/data/store";
import { publish } from "@/lib/platform/events";
import { runHooks } from "@/lib/platform/hooks";
import { notify } from "@/lib/platform/notifications";
import { getRule } from "@/lib/platform/rules";
import { currentActor } from "@/lib/platform/scope";
import { canAccess, roleById, type RoleId } from "@/lib/rbac/roles";
import { moneyShort } from "@/lib/format";
import { auditAs } from "@/modules/monitoring/audit";
import { nextOnboardingStatus, type ExposureRow, type ExposureStamp, type OnboardingKind, type OnboardingStatus } from "./logic";
import "./platform";
import { useMiddleOfficeStore, type OnboardingRecord } from "./store";

export type Result<T = object> = ({ ok: true } & T) | { ok: false; reason: string };

const M = "middle-office";
const NO_ACCESS = "You need edit access to the Middle office module.";
const allowed = () => canAccess(roleById[currentActor().roleId], "middle-office", "edit");

/** Verify or query a credit request's exposure and limit utilisation. A query needs a reason; both are audited and evented. */
export async function recordExposureCheck(row: ExposureRow, obligorName: string, outcome: "Verified" | "Queried", note: string): Promise<Result<{ stamp: ExposureStamp }>> {
  if (!allowed()) return { ok: false, reason: NO_ACCESS };
  const min = getRule<number>("middle-office.exposure.minReasonLength");
  if ((outcome === "Queried" || note.trim()) && note.trim().length < min) return { ok: false, reason: `Add a ${outcome === "Queried" ? "query reason" : "note"} of at least ${min} characters.` };
  const actor = currentActor();
  const hook = await runHooks("middle-office.exposure.verify.before", { row, outcome, note, actor });
  if (!hook.ok) return { ok: false, reason: `Blocked by ${hook.vetoedBy}: ${hook.reason}` };
  const before = useMiddleOfficeStore.getState().stamps[row.applicationId];
  const stamp: ExposureStamp = { status: outcome, by: actor.name, byId: actor.id, at: new Date().toISOString(), exposureNgn: row.exposureNgn, limitNgn: row.limitNgn, note: note.trim() };
  useMiddleOfficeStore.getState().setStamp(row.applicationId, stamp);
  const verb = outcome === "Verified" ? "verified" : "queried";
  auditAs(actor, {
    action: `Exposure and limit utilisation ${verb} (Middle office)`,
    entityType: "Application",
    entityId: row.applicationId,
    before: before ? `${before.status} ${before.at.slice(0, 10)}` : "Not verified",
    after: `${outcome} · exposure ${moneyShort(row.exposureNgn)} of limit ${moneyShort(row.limitNgn)}${note.trim() ? ` · ${note.trim()}` : ""}`,
  });
  publish(`middle-office.exposure.${verb}`, { module: M, subject: { type: "Application", id: row.applicationId, title: `${row.applicationId} · ${obligorName}`, href: "/middle-office/exposure" }, payload: { exposureNgn: row.exposureNgn, limitNgn: row.limitNgn, utilisationPct: Math.round(row.utilisationPct), level: row.level, note: note.trim() } });
  try {
    notify({
      templateId: "middle-office.exposure-verified",
      toRoles: getRule<RoleId[]>("middle-office.exposure.notifyRoles"),
      href: "/middle-office/exposure",
      data: { request: row.applicationId, obligor: obligorName, outcome: verb, exposure: moneyShort(row.exposureNgn), limit: moneyShort(row.limitNgn), utilisation: `${Math.round(row.utilisationPct)}%`, note: note.trim() || "—", by: actor.name },
    });
  } catch {
    // Template removed by the tenant: the verification stands.
  }
  await runHooks("middle-office.exposure.verify.after", { row, stamp, actor });
  return { ok: true, stamp };
}

/* ---------------- Onboarding ---------------- */

const EVENT: Record<OnboardingStatus, string> = { Submitted: "submitted", "KYC verified": "kyc-verified", Approved: "approved", Rejected: "rejected" };

function announce(rec: OnboardingRecord, actor: { name: string }) {
  publish(`middle-office.onboarding.${EVENT[rec.status]}`, { module: M, subject: { type: "Onboarding", id: rec.id, title: `${rec.id} · ${rec.name}`, href: "/middle-office/onboarding" }, payload: { kind: rec.kind, status: rec.status } });
  try {
    notify({ templateId: "middle-office.onboarding-update", toRoles: getRule<RoleId[]>("middle-office.onboarding.notifyRoles"), href: "/middle-office/onboarding", data: { id: rec.id, name: rec.name, kind: rec.kind, status: rec.status, by: actor.name } });
  } catch {
    // Template removed by the tenant.
  }
}

export function submitOnboarding(input: { name: string; kind: OnboardingKind; rcNumber: string }): Result<{ id: string }> {
  if (!allowed()) return { ok: false, reason: NO_ACCESS };
  if (!input.name.trim()) return { ok: false, reason: "Enter the counterparty name." };
  const actor = currentActor();
  const now = new Date().toISOString();
  const rec: OnboardingRecord = { id: newId("ONB"), name: input.name.trim(), kind: input.kind, rcNumber: input.rcNumber.trim(), status: "Submitted", submittedBy: actor.name, submittedAt: now, history: [{ status: "Submitted", by: actor.name, at: now }] };
  useMiddleOfficeStore.getState().addOnboarding(rec);
  auditAs(actor, { action: "Onboarding submitted", entityType: "Onboarding", entityId: rec.id, after: `${rec.kind} · ${rec.name}` });
  announce(rec, actor);
  return { ok: true, id: rec.id };
}

/** Move a submission to its next status (Submitted → KYC verified → Approved) or reject it with a reason. */
export async function advanceOnboarding(id: string, to: "next" | "Rejected", note = ""): Promise<Result> {
  if (!allowed()) return { ok: false, reason: NO_ACCESS };
  const rec = useMiddleOfficeStore.getState().onboarding.find((r) => r.id === id);
  if (!rec) return { ok: false, reason: "Submission not found." };
  const target = to === "next" ? nextOnboardingStatus(rec.status) : "Rejected";
  if (!target) return { ok: false, reason: `Onboarding is already ${rec.status.toLowerCase()}.` };
  if (rec.status === "Approved" || rec.status === "Rejected") return { ok: false, reason: `Onboarding is already ${rec.status.toLowerCase()}.` };
  const min = getRule<number>("middle-office.onboarding.minReasonLength");
  if (target === "Rejected" && note.trim().length < min) return { ok: false, reason: `Give a rejection reason of at least ${min} characters.` };
  const actor = currentActor();
  const hook = await runHooks("middle-office.onboarding.advance.before", { record: rec, to: target, actor });
  if (!hook.ok) return { ok: false, reason: `Blocked by ${hook.vetoedBy}: ${hook.reason}` };
  const next: OnboardingRecord = { ...rec, status: target, history: [...rec.history, { status: target, by: actor.name, at: new Date().toISOString(), note: note.trim() || undefined }] };
  useMiddleOfficeStore.getState().updateOnboarding(id, { status: next.status, history: next.history });
  auditAs(actor, { action: `Onboarding ${target.toLowerCase()}`, entityType: "Onboarding", entityId: id, before: rec.status, after: `${target}${note.trim() ? ` · ${note.trim()}` : ""}` });
  announce(next, actor);
  await runHooks("middle-office.onboarding.advance.after", { record: next, actor });
  return { ok: true };
}
