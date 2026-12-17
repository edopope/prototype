/**
 * Portfolio & MIS user scope (invariant 9; review items BDM-2, GH-3, DED-2, RH-1).
 *
 * The signed-in role decides how much of the book is visible, from tenant business rules, never from role names in code:
 *  - branch roles (BDM, account officer)  -> their own branch only;
 *  - group roles (group head)             -> every branch in their group, with a view by BDM;
 *  - directorate roles (directorate head, regional head) -> every branch of their directorate;
 *  - everyone else with the module        -> the whole bank.
 * The org hierarchy (directorate, group, branch) is rule `portfolio.scope.hierarchy`, one "Directorate|Group|Branch" entry per
 * branch. A user belongs to the unit that contains their branch.
 */
import type { Application, Facility, Obligor } from "@/lib/data/types";
import type { RoleId } from "@/lib/rbac/roles";
import { getRule } from "@/lib/platform/rules";
import { PORTFOLIO_RULES as R } from "./rule-keys";

export type OrgUnit = { directorate: string; group: string; branch: string };
export type ScopeLevel = "bank" | "directorate" | "group" | "branch";
export type PortfolioScope = {
  level: ScopeLevel;
  /** Branches in scope; null = the whole bank. */
  branches: string[] | null;
  /** Human label, e.g. "Branch: Ikeja". */
  label: string;
};

/** Parse the hierarchy rule ("Directorate|Group|Branch" entries). */
export function orgUnits(): OrgUnit[] {
  return (getRule<string[]>(R.scopeHierarchy) ?? [])
    .map((row) => row.split("|").map((x) => x.trim()))
    .filter((p) => p.length === 3 && p.every(Boolean))
    .map(([directorate, group, branch]) => ({ directorate: directorate!, group: group!, branch: branch! }));
}

/** Resolve the scope of a role at a branch. Pure apart from reading business rules. */
export function resolvePortfolioScope(roleId: RoleId | undefined, userBranch: string | undefined): PortfolioScope {
  const bank: PortfolioScope = { level: "bank", branches: null, label: "Whole bank" };
  if (!roleId) return bank;
  const units = orgUnits();
  const mine = units.find((u) => u.branch === userBranch);
  const own = (): PortfolioScope => ({ level: "branch", branches: [userBranch ?? ""], label: `Branch: ${userBranch || "unassigned"}` });
  if (getRule<RoleId[]>(R.scopeBranchRoles).includes(roleId)) return own();
  if (getRule<RoleId[]>(R.scopeGroupRoles).includes(roleId)) {
    if (!mine) return own();
    return { level: "group", branches: units.filter((u) => u.group === mine.group).map((u) => u.branch), label: `Group: ${mine.group}` };
  }
  if (getRule<RoleId[]>(R.scopeDirectorateRoles).includes(roleId)) {
    if (!mine) return own();
    return { level: "directorate", branches: units.filter((u) => u.directorate === mine.directorate).map((u) => u.branch), label: `Directorate: ${mine.directorate}` };
  }
  return bank;
}

/** Narrow the spine to the scope. Obligors by their branch; applications by their obligor. */
export function scopeSpine(scope: PortfolioScope, facilities: Facility[], obligors: Obligor[], applications: Application[]) {
  if (!scope.branches) return { facilities, obligors, applications };
  const set = new Set(scope.branches);
  const obl = obligors.filter((o) => set.has(o.branch));
  const ids = new Set(obl.map((o) => o.id));
  return { facilities: facilities.filter((f) => set.has(f.branch)), obligors: obl, applications: applications.filter((a) => ids.has(a.obligorId)) };
}

// ---------------------------------------------------------------------------------------------------------------
// Weighted averages (BDM-3, CCO-6, DED-3): rate of return. The weighted risk rating is the existing WARR.
// ---------------------------------------------------------------------------------------------------------------

export type WeightedReturn = { weightedRatePct: number; weightedTotalReturnPct: number; fundedBase: number };

/**
 * Weighted-average rate of return over the funded book: interest rate weighted by outstanding balance, and the total return
 * (interest plus the annual fee-income rule applied to the approved amount) over the same funded base.
 * Open question: confirm the definition of "total return" with Credigit.
 */
export function weightedReturn(live: Facility[], feeIncomePct: number, funded: (f: Facility) => number): WeightedReturn {
  let base = 0, interest = 0, fees = 0;
  for (const f of live) {
    const bal = funded(f);
    if (!bal) continue;
    base += bal;
    interest += (bal * f.ratePct) / 100;
    fees += (f.approvedAmount * feeIncomePct) / 100;
  }
  return { weightedRatePct: base ? (interest / base) * 100 : 0, weightedTotalReturnPct: base ? ((interest + fees) / base) * 100 : 0, fundedBase: base };
}
