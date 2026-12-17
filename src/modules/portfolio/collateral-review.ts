/**
 * Collateral assessment under Portfolio & MIS (review LR-3): coverage, last valuation date, items not yet perfected and
 * outstanding collateral, by sector, product, segment and branch and across the whole portfolio.
 *
 * Lendable value of an item = market value after its haircut. An item securing several facilities is shared equally between
 * them. "Outstanding collateral" is read as the lendable value still held against live exposure; the definition is an open
 * question for Credigit (docs/OPEN-QUESTIONS.md).
 */
import type { Collateral, Facility, Obligor, Sector } from "@/lib/data/types";
import { DEMO_NOW } from "@/lib/data/seed";
import { liveFacilities, onBalance, offBalance, productGroup, share, sum } from "./selectors";

export type CollateralDimension = "Sector" | "Product" | "Segment" | "Branch" | "Whole portfolio";
export const COLLATERAL_DIMENSIONS: CollateralDimension[] = ["Whole portfolio", "Sector", "Product", "Segment", "Branch"];

export type CollateralReviewRow = {
  key: string;
  exposure: number;
  /** Lendable collateral value allocated to the group. */
  held: number;
  coveragePct: number;
  /** Latest valuation date among the group's items (ISO), or "" when none. */
  lastValuation: string;
  items: number;
  notPerfected: number;
  notPerfectedValue: number;
  revaluationOverdue: number;
  /** Exposure not covered by lendable collateral. */
  uncovered: number;
};

const lendable = (c: Collateral) => c.marketValue * (1 - c.haircutPct / 100);

export function collateralReview(
  dimension: CollateralDimension,
  facilities: Facility[],
  obligors: Obligor[],
  sectors: Sector[],
  collateral: Collateral[],
): CollateralReviewRow[] {
  const obligorById = new Map(obligors.map((o) => [o.id, o]));
  const sectorName = new Map(sectors.map((s) => [s.id, s.name]));
  const itemById = new Map(collateral.map((c) => [c.id, c]));
  const live = liveFacilities(facilities).filter((f) => obligorById.has(f.obligorId));
  const keyOf = (f: Facility): string => {
    const o = obligorById.get(f.obligorId)!;
    switch (dimension) {
      case "Sector": return sectorName.get(o.sectorId) ?? o.sectorId;
      case "Product": return productGroup(f.product);
      case "Segment": return o.type;
      case "Branch": return f.branch;
      default: return "Whole portfolio";
    }
  };
  // Number of live facilities each item secures (to share its value).
  const liveIds = new Set(live.map((f) => f.id));
  const securing = (c: Collateral) => Math.max(1, c.facilityIds.filter((id) => liveIds.has(id)).length);
  const groups = new Map<string, { facilities: Facility[]; items: Map<string, number> }>();
  for (const f of live) {
    const g = groups.get(keyOf(f)) ?? { facilities: [], items: new Map<string, number>() };
    g.facilities.push(f);
    const ids = new Set([...f.collateralIds, ...collateral.filter((c) => c.facilityIds.includes(f.id)).map((c) => c.id)]);
    for (const id of ids) if (itemById.has(id)) g.items.set(id, (g.items.get(id) ?? 0) + 1);
    groups.set(keyOf(f), g);
  }
  return [...groups.entries()]
    .map(([key, g]): CollateralReviewRow => {
      const exposure = sum(g.facilities, (f) => onBalance(f) + offBalance(f));
      const items = [...g.items.keys()].map((id) => itemById.get(id)!);
      const held = sum(items, (c) => (lendable(c) * (g.items.get(c.id) ?? 1)) / securing(c));
      const unperfected = items.filter((c) => c.perfection !== "Perfected");
      const dates = items.map((c) => c.valuedAt).sort();
      return {
        key,
        exposure,
        held,
        coveragePct: share(held, exposure),
        lastValuation: dates[dates.length - 1] ?? "",
        items: items.length,
        notPerfected: unperfected.length,
        notPerfectedValue: sum(unperfected, lendable),
        revaluationOverdue: items.filter((c) => new Date(c.nextRevaluation) < DEMO_NOW).length,
        uncovered: Math.max(0, exposure - held),
      };
    })
    .sort((a, b) => b.exposure - a.exposure);
}
