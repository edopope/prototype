import { describe, expect, it } from "vitest";
import "@/lib/platform/registry";
import { createSeed } from "@/lib/data/seed";
import type { Application } from "@/lib/data/types";
import { getRule } from "@/lib/platform/rules";
import { canSeeAggregateScore, ratingBreakdown } from "@/modules/credit-analysis/rating";
import { assembleCpm, cpmEmailSummary } from "./cpm";
import { bureauAdverse, bureauReports, reconciliation } from "./data";
import { lendingValue, limitGate, runEngine, tagCovenants } from "./logic";
import { offBalanceProducts } from "./params";

const d = createSeed();

function build(app: Application, aggregateHidden = false) {
  const obligor = d.obligors.find((o) => o.id === app.obligorId)!;
  const collateral = d.collateral.filter((c) => app.collateralIds.includes(c.id));
  const total = collateral.reduce((s, c) => s + lendingValue(c), 0);
  const bureau = bureauReports(obligor, d.facilities);
  const adverse = bureauAdverse(bureau);
  const gate = limitGate({ id: app.id, product: app.product, amount: app.amount, obligorId: app.obligorId }, obligor, d.facilities, d.obligors, d.sectors);
  const engine = runEngine({ obligor, copRatio: app.copRatio, copExplained: false, limitGate: app.limitGate, bureauAdverse: adverse, coverage: app.amount ? total / app.amount : 0 });
  const clauses = tagCovenants({ product: app.product, obligor, tenorMonths: app.tenorMonths, collateral, position: engine.position });
  const rating = ratingBreakdown({ scores: obligor.rar }, { securityCoverPct: (total / app.amount) * 100, tenorMonths: app.tenorMonths, copRatio: app.copRatio ?? null, limitUtilisationPct: gate.solUtilisation * 100 });
  return assembleCpm({
    app,
    obligor,
    sectorName: d.sectors.find((s) => s.id === obligor.sectorId)?.name,
    contingent: offBalanceProducts().includes(app.product),
    offBalanceWeightPct: getRule<number>("origination.offBalanceWeightPct"),
    collateral,
    engine,
    gate,
    rec: reconciliation(obligor),
    bureau,
    adverse,
    extra: {},
    comments: [],
    users: d.users,
    covenants: clauses,
    rating: aggregateHidden ? null : rating,
    aggregateHidden,
    generatedAt: "2026-12-15T09:00:00.000Z",
    generatedBy: "Test user",
  });
}

const base = d.applications[0]!;
const apg: Application = { ...base, product: "Advance payment guarantee" };
const term: Application = { ...base, product: "Term loan" };

describe("credit proposal memo assembly", () => {
  it("builds a complete memo of 13 sections for a term loan", () => {
    const doc = build(term);
    expect(doc.sections).toHaveLength(13);
    expect(doc.sections.map((s) => s.number)).toEqual(Array.from({ length: 13 }, (_, i) => i + 1));
    expect(doc.instrument).toBe("Funded");
    expect(doc.reference).toBe(`CPM-${term.id}`);
    const facility = doc.sections.find((s) => s.id === "facility")!;
    expect(JSON.stringify(facility)).toContain("funded, counted in full");
    expect(JSON.stringify(facility)).toContain("Disbursement of the facility");
  });

  it("states the contingent weighting and release for an APG", () => {
    const doc = build(apg);
    expect(doc.instrument).toBe("Contingent");
    const facility = JSON.stringify(doc.sections.find((s) => s.id === "facility"));
    expect(facility).toContain(`${getRule<number>("origination.offBalanceWeightPct")}% weighting`);
    expect(facility).toContain("Release of the instrument");
  });

  it("includes the rating breakdown, or says the aggregate is hidden", () => {
    const shown = JSON.stringify(build(term).sections.find((s) => s.id === "rar"));
    expect(shown).toContain("Overall rating");
    const hidden = JSON.stringify(build(term, true).sections.find((s) => s.id === "rar"));
    expect(hidden).not.toContain("Overall rating");
    expect(hidden).toContain("risk functions only");
  });

  it("summarises the memo for the e-mail", () => {
    const doc = build(apg);
    expect(cpmEmailSummary(doc)).toContain(doc.reference);
    expect(cpmEmailSummary(doc)).toContain("contingent");
  });
});

describe("aggregate score visibility", () => {
  it("hides the aggregate score from front office and keeps it for analyst to CRO", () => {
    for (const r of ["account-officer", "bdm", "group-head", "directorate-head"] as const) expect(canSeeAggregateScore(r), r).toBe(false);
    for (const r of ["credit-analyst", "cco", "cro", "head-of-risk"] as const) expect(canSeeAggregateScore(r), r).toBe(true);
    expect(canSeeAggregateScore(undefined)).toBe(false);
  });
});
