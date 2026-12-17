/**
 * Dashboard figures as pure functions (testable without React or the stores).
 * Review of 15 Dec 2026, Section 4 (AO-1, BDM-1, CAD-1, LR-1, CCO-3/4, X8, CA-5).
 *
 * Definitions (also shown as help text on the dashboard):
 *  - Open applications = applications still in origination (Draft … Approval). The stage counts of those stages add up to it.
 *  - Post-approval stages (Offer, Conditions, Disbursement) and closed outcomes (Booked, Declined, Withdrawn) are listed after them;
 *    open + post-approval + closed = all applications in scope.
 *  - SLA breaches = open applications past their service level agreement date, split into "with me" and "pending upstream".
 *  - "In progress" and "Pending" Operations requests are one figure: open requests.
 */
import type { Application, ApplicationStage } from "@/lib/data/types";

export const DAY_MS = 24 * 60 * 60 * 1000;

export type StageGroup = "open" | "post-approval" | "closed";

export const stageGroups: Record<ApplicationStage, StageGroup> = {
  Draft: "open",
  Documents: "open",
  Analysis: "open",
  Recommendation: "open",
  Approval: "open",
  Offer: "post-approval",
  Conditions: "post-approval",
  Disbursement: "post-approval",
  Booked: "closed",
  Declined: "closed",
  Withdrawn: "closed",
};

export const stageOrder = Object.keys(stageGroups) as ApplicationStage[];

/** One-line definitions of every pipeline stage (CCO-4, CA-5). Copy only; no business values. */
export const stageDefinitions: Record<ApplicationStage, string> = {
  Draft: "Request started but not yet submitted for analysis.",
  Documents: "Documents and information are collected and verified before analysis starts.",
  Analysis: "The credit analyst records the 360 RAR analysis (the analysis record); the limit gate and system recommendation follow.",
  Recommendation: "Analysis is recorded; the credit memo and recommendation are with the reviewers for sign-off.",
  Approval: "With the approvers in the approval chain, tier by tier, for a decision.",
  Offer: "Approved. The offer letter is issued and waiting for the customer's acceptance.",
  Conditions: "A working stage, not a counter: the offer is accepted and the conditions precedent must be met before release.",
  Disbursement: "Conditions cleared. The drawdown is prepared by the Maker and authorised by a different Checker.",
  Booked: "Disbursed or issued and booked. A running total to date, not a period count.",
  Declined: "Closed without credit: the approvers declined the request. A total to date.",
  Withdrawn: "Closed without credit: the request was withdrawn. A total to date.",
};

export const COUNTS_ARE_LIVE = "Open and post-approval counts are live (where each application is today). Booked, Declined and Withdrawn are totals to date, not period counts.";
export const OPEN_APPLICATIONS_HELP = "Applications still in origination: Draft, Documents, Analysis, Recommendation and Approval. The five stage counts add up to this figure.";
export const SLA_HELP = "SLA = service level agreement (turnaround time). A breach is an open application past its SLA date.";
export const SLA_WITH_ME_HELP = "With me: past-SLA applications waiting on me now (my own stages or my decision).";
export const SLA_UPSTREAM_HELP = "Pending upstream: past-SLA applications that sit with someone else in the approval chain.";
export const SOL_HELP = "SOL = single obligor limit: the most the bank may lend to one obligor.";

export type ApplicationFigures = {
  total: number;
  open: number;
  openValue: number;
  /** Counts of every stage in pipeline order; grouped totals reconcile to `total`. */
  stages: Array<{ stage: ApplicationStage; group: StageGroup; count: number; definition: string }>;
  postApproval: number;
  closed: number;
  sla: { breaches: number; withMe: number; upstream: number; dueSoon: number };
};

export type ApplicationFigureInput = {
  apps: Application[];
  nowMs: number;
  /** Rule workspace.slaDueSoonDays. */
  dueSoonDays: number;
  /** Stages this role works on itself (a past-SLA application in one of them is "with me"). */
  ownedStages: ApplicationStage[];
  /** Application ids waiting on this user's decision. */
  awaitingIds: ReadonlySet<string>;
};

export function applicationFigures({ apps, nowMs, dueSoonDays, ownedStages, awaitingIds }: ApplicationFigureInput): ApplicationFigures {
  const stages = stageOrder.map((stage) => ({ stage, group: stageGroups[stage], count: apps.filter((a) => a.stage === stage).length, definition: stageDefinitions[stage] }));
  const open = apps.filter((a) => stageGroups[a.stage] === "open");
  const breached = open.filter((a) => new Date(a.slaDueAt).getTime() < nowMs);
  const withMe = breached.filter((a) => awaitingIds.has(a.id) || ownedStages.includes(a.stage));
  const dueSoon = open.filter((a) => {
    const t = new Date(a.slaDueAt).getTime();
    return t >= nowMs && t - nowMs <= dueSoonDays * DAY_MS;
  });
  return {
    total: apps.length,
    open: open.length,
    openValue: open.reduce((s, a) => s + a.amount, 0),
    stages,
    postApproval: stages.filter((s) => s.group === "post-approval").reduce((n, s) => n + s.count, 0),
    closed: stages.filter((s) => s.group === "closed").reduce((n, s) => n + s.count, 0),
    sla: { breaches: breached.length, withMe: withMe.length, upstream: breached.length - withMe.length, dueSoon: dueSoon.length },
  };
}

/** Operations requests: Pending and In progress are one "open" figure (AO-1). */
export function openRequestCount(requests: Array<{ status: string }>): number {
  return requests.filter((r) => r.status === "Pending" || r.status === "In progress").length;
}

// ---------------------------------------------------------------- tiles

export type FigureTile = { id: string; label: string; value: number; hint: string; href: string; tone: "accent" | "warning" | "success" | "info" | "danger" | "neutral" };

/** Which dashboard family a role belongs to (drives the tile set). */
export type DashboardKind = "front" | "approver" | "credit-admin" | "monitoring" | "ops" | "risk" | "admin";

/** Front-office / BDM / credit-admin tiles: one Open applications tile, a separate SLA tile, no duplicates. Every tile links to the list behind it. */
export function applicationTiles(f: ApplicationFigures, opts: { kind: DashboardKind; awaiting: number; awaitingOverdue: number; scope: "created" | "all" }): FigureTile[] {
  const q = (extra: string) => (opts.scope === "created" ? `/origination?scope=created&${extra}` : `/origination?${extra}`);
  const tiles: FigureTile[] = [
    { id: "open", label: "Open applications", value: f.open, hint: "Draft to Approval · live", href: opts.scope === "created" ? "/origination?scope=created" : "/origination", tone: "accent" },
    { id: "sla", label: "SLA breaches", value: f.sla.breaches, hint: `${f.sla.withMe} with me · ${f.sla.upstream} pending upstream`, href: q("sla=Breached"), tone: f.sla.breaches ? "danger" : "success" },
    { id: "due-soon", label: "SLA due soon", value: f.sla.dueSoon, hint: "Open applications not yet breached", href: q("sla=Due%20soon"), tone: f.sla.dueSoon ? "warning" : "success" },
  ];
  if (opts.kind === "approver" || opts.kind === "credit-admin") {
    tiles.unshift({ id: "awaiting", label: "Awaiting my decision", value: opts.awaiting, hint: `${opts.awaitingOverdue} past SLA`, href: "/inbox", tone: opts.awaitingOverdue ? "warning" : "accent" });
  }
  if (opts.kind === "front") {
    tiles.push({ id: "post-approval", label: "Offer to disbursement", value: f.postApproval, hint: "Offer, Conditions, Disbursement · live", href: opts.scope === "created" ? "/origination?scope=created" : "/origination", tone: "info" });
  }
  return tiles;
}

// ---------------------------------------------------------------- loan review officer (LR-1)

export type MonitoringInput = {
  /** Distinct facility ids with a note or covenant test recorded today. */
  reviewedToday: number;
  covenantBreaches: number;
  turnoverBreaches: number;
  pastDue: number;
  openExceptions: number;
  escalated: number;
  awaitingPerfectionOrInsurance: number;
};

export function monitoringTiles(m: MonitoringInput): FigureTile[] {
  const t = (id: string, label: string, value: number, hint: string, href: string, tone: FigureTile["tone"]): FigureTile => ({ id, label, value, hint, href, tone: value ? tone : "success" });
  return [
    { id: "reviewed", label: "Accounts reviewed today", value: m.reviewedToday, hint: "Facility notes and covenant tests recorded today", href: "/monitoring", tone: "accent" },
    t("covenant", "Accounts in covenant breach", m.covenantBreaches, "Covenant tests failed", "/monitoring/covenants", "danger"),
    t("turnover", "Accounts with turnover breaches", m.turnoverBreaches, "Turnover / domiciliation covenants failed", "/monitoring/covenants", "danger"),
    t("past-due", "Accounts with past-due obligations", m.pastDue, "Active facilities with days past due above zero", "/monitoring/past-due", "warning"),
    t("exceptions", "Exceptions and escalations", m.openExceptions, `${m.escalated} escalated`, "/monitoring/exceptions", "warning"),
    t("collateral", "Facilities awaiting collateral perfection or insurance", m.awaitingPerfectionOrInsurance, "Security not yet perfected, or insurance lapsed", "/collateral", "warning"),
  ];
}

export type MonitoringSources = {
  facilities: Array<{ id: string; status: string; dpd: number }>;
  covenants: Array<{ id: string; facilityId: string; kind: string; status: string }>;
  exceptions: Array<{ status: string }>;
  notes: Record<string, Array<{ at: string }>>;
  tests: Record<string, { status: string; at: string }>;
  collateral: Array<{ perfection: string; insuranceExpiry?: string; facilityIds: string[] }>;
  nowMs: number;
  /** Wall-clock now: items recorded in this browser carry real timestamps, seeded ones the demo date. */
  realNowMs: number;
};

const sameDay = (iso: string, ms: number) => new Date(iso).toDateString() === new Date(ms).toDateString();

/** Flash points for the loan review officer (LR-1). Every figure counts accounts (facilities), except exceptions. */
export function monitoringInput(s: MonitoringSources): MonitoringInput {
  const active = new Set(s.facilities.filter((f) => f.status === "Active" || f.status === "Restructured").map((f) => f.id));
  const facilityOfCovenant = new Map(s.covenants.map((c) => [c.id, c.facilityId]));
  const reviewed = new Set<string>();
  for (const [facilityId, list] of Object.entries(s.notes)) if (list.some((n) => sameDay(n.at, s.nowMs) || sameDay(n.at, s.realNowMs))) reviewed.add(facilityId);
  for (const [covenantId, t] of Object.entries(s.tests)) {
    const fid = facilityOfCovenant.get(covenantId);
    if (fid && (sameDay(t.at, s.nowMs) || sameDay(t.at, s.realNowMs))) reviewed.add(fid);
  }
  const statusOf = (c: MonitoringSources["covenants"][number]) => s.tests[c.id]?.status ?? c.status;
  const breached = s.covenants.filter((c) => active.has(c.facilityId) && statusOf(c) === "Breached");
  const lapsed = (iso?: string) => (iso ? new Date(iso).getTime() < s.nowMs : false);
  const unperfected = new Set<string>();
  for (const c of s.collateral) if (c.perfection !== "Perfected" || lapsed(c.insuranceExpiry)) for (const id of c.facilityIds) if (active.has(id)) unperfected.add(id);
  return {
    reviewedToday: reviewed.size,
    covenantBreaches: new Set(breached.map((c) => c.facilityId)).size,
    turnoverBreaches: new Set(breached.filter((c) => c.kind === "Turnover / domiciliation").map((c) => c.facilityId)).size,
    pastDue: s.facilities.filter((f) => active.has(f.id) && f.dpd > 0).length,
    openExceptions: s.exceptions.filter((e) => e.status !== "Resolved").length,
    escalated: s.exceptions.filter((e) => e.status === "Escalated").length,
    awaitingPerfectionOrInsurance: unperfected.size,
  };
}
