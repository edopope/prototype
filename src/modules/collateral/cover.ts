/**
 * Collateral insurance, revaluation and coverage calculations (COL-1). Pure functions: every threshold is passed in
 * (callers read the business rules `collateral.insurance.warningDays`, `collateral.revaluation.cycleMonths`,
 * `collateral.coverage.minCoverPct`).
 */
import { addDays, addMonths } from "date-fns";

export type InsuranceState = "valid" | "expiring" | "expired" | "none";

/** Insurance status at `now`: expired when the expiry is before now; expiring when within `warningDays`. */
export function insuranceStatus(expiry: string | undefined, now: Date, warningDays: number): InsuranceState {
  if (!expiry) return "none";
  const e = new Date(expiry);
  if (e < now) return "expired";
  return e < addDays(now, warningDays) ? "expiring" : "valid";
}

/** Whole days from `now` to `expiry` (negative when past). */
export function daysTo(expiry: string, now: Date): number {
  return Math.round((new Date(expiry).getTime() - now.getTime()) / 86_400_000);
}

/** Revaluation due date: last valuation plus the revaluation cycle (rule `collateral.revaluation.cycleMonths`). */
export function revaluationDue(valuedAt: string, cycleMonths: number): Date {
  return addMonths(new Date(valuedAt), cycleMonths);
}

export function revaluationOverdue(valuedAt: string, cycleMonths: number, now: Date): boolean {
  return revaluationDue(valuedAt, cycleMonths) < now;
}

export type CoverageItem = { adjusted: number; eligible: boolean };
export type CoverageResult = { collateralValue: number; ineligibleValue: number; facility: number; coveragePct: number; shortfall: number; status: "covered" | "shortfall" | "unsecured" };

/** Coverage of a credit request: haircut-adjusted value of perfected collateral vs the facility amount. */
export function coverage(items: CoverageItem[], facility: number, minCoverPct: number): CoverageResult {
  const collateralValue = items.filter((i) => i.eligible).reduce((a, i) => a + i.adjusted, 0);
  const ineligibleValue = items.filter((i) => !i.eligible).reduce((a, i) => a + i.adjusted, 0);
  const coveragePct = facility > 0 ? (collateralValue / facility) * 100 : 0;
  const required = (facility * minCoverPct) / 100;
  const shortfall = Math.max(0, Math.round(required - collateralValue));
  return { collateralValue, ineligibleValue, facility, coveragePct, shortfall, status: items.length === 0 ? "unsecured" : shortfall > 0 ? "shortfall" : "covered" };
}
