/**
 * Tracking of logged deferrals and waivers (review CAD-3): the state of an entry at a point in time, what counts as
 * "in force", and the open-condition rule. Pure functions. The expiring-soon window is the business rule
 * `credit-admin.waiverReminderDays`, passed in by the caller; the clock is the demo clock (DEMO_NOW) passed as `now`.
 */
import type { LoggedWaiver } from "./store";

export type TrackingState = "Pending" | "In force" | "Expiring soon" | "Expired" | "Cleared" | "Declined";

const DAY = 86_400_000;

/** Whole days from `now` to `dueOn` (negative when past); null without a valid date. */
export function daysUntil(dueOn: string | undefined, now: Date): number | null {
  if (!dueOn) return null;
  const t = new Date(dueOn).getTime();
  return Number.isNaN(t) ? null : Math.ceil((t - now.getTime()) / DAY);
}

/** Declined / Cleared are terminal; an entry with no approval reference and not agreed at approval is Pending. */
export function trackingState(w: Pick<LoggedWaiver, "declinedAt" | "clearedAt" | "approvalRef" | "agreedAtApproval" | "expiryDate">, now: Date, soonDays: number): TrackingState {
  if (w.declinedAt) return "Declined";
  if (w.clearedAt) return "Cleared";
  if (!w.agreedAtApproval && !w.approvalRef?.trim()) return "Pending";
  const left = daysUntil(w.expiryDate, now);
  if (left == null) return "In force";
  if (left < 0) return "Expired";
  return left <= soonDays ? "Expiring soon" : "In force";
}

/** In force = approved, not cleared and not yet expired (expiring soon is still in force). */
export const isInForce = (s: TrackingState): boolean => s === "In force" || s === "Expiring soon";

/** A waived / deferred condition that is in force is not a pending item; expired or pending entries leave it open. */
export const coversCondition = (s: TrackingState): boolean => isInForce(s);

/** Count of pending checklist items once in-force waivers/deferrals are taken out. */
export function pendingItemCount(conditions: Array<{ id: string; status: string }>, tracked: Array<{ conditionId: string; state: TrackingState }>): number {
  const covered = new Set(tracked.filter((t) => coversCondition(t.state)).map((t) => t.conditionId));
  return conditions.filter((c) => c.status === "pending" && !covered.has(c.id)).length;
}

export const trackingTones = { Pending: "info", "In force": "success", "Expiring soon": "warning", Expired: "danger", Cleared: "neutral", Declined: "neutral" } as const;

/** Map a tile / `?status=` slug to the state(s) it filters. */
export const statusSlugs: Record<string, TrackingState[]> = {
  pending: ["Pending"],
  "in-force": ["In force", "Expiring soon"],
  "expiring-soon": ["Expiring soon"],
  expired: ["Expired"],
  cleared: ["Cleared"],
  declined: ["Declined"],
};
