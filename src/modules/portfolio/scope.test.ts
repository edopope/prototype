import { describe, expect, it } from "vitest";
import "@/lib/platform/registry";
import { createSeed } from "@/lib/data/seed";
import { collateralReview } from "./collateral-review";
import { resolvePortfolioScope, scopeSpine, weightedReturn } from "./scope";
import { onBalance } from "./selectors";

describe("portfolio scope (BDM-2, GH-3, DED-2)", () => {
  it("limits a BDM to the own branch", () => {
    const s = resolvePortfolioScope("bdm", "Ikeja");
    expect(s.level).toBe("branch");
    expect(s.branches).toEqual(["Ikeja"]);
  });
  it("gives a group head every branch of the group", () => {
    const s = resolvePortfolioScope("group-head", "Ikeja");
    expect(s.level).toBe("group");
    expect(s.branches).toEqual(expect.arrayContaining(["Ikeja", "Apapa"]));
    expect(s.branches).not.toContain("Kano");
  });
  it("gives a directorate head the directorate only", () => {
    const s = resolvePortfolioScope("directorate-head", "Kano");
    expect(s.level).toBe("directorate");
    expect(s.branches).toEqual(expect.arrayContaining(["Kano", "Kaduna", "Abuja Central"]));
    expect(s.branches).not.toContain("Ikeja");
  });
  it("leaves CRO, CCO and MD bank-wide", () => {
    for (const r of ["cro", "cco", "md"] as const) expect(resolvePortfolioScope(r, "Ikeja").branches).toBeNull();
  });
  it("narrows the spine to the scope's branches", () => {
    const d = createSeed();
    const scope = resolvePortfolioScope("bdm", "Ikeja");
    const out = scopeSpine(scope, d.facilities, d.obligors, d.applications);
    expect(out.facilities.every((f) => f.branch === "Ikeja")).toBe(true);
    expect(out.obligors.every((o) => o.branch === "Ikeja")).toBe(true);
  });
});

describe("weighted averages and collateral assessment", () => {
  const d = createSeed();
  it("weights the rate by funded balance", () => {
    const r = weightedReturn(d.facilities, 1, onBalance);
    expect(r.weightedRatePct).toBeGreaterThan(0);
    expect(r.weightedTotalReturnPct).toBeGreaterThanOrEqual(r.weightedRatePct);
  });
  it("covers the whole portfolio and each dimension", () => {
    const whole = collateralReview("Whole portfolio", d.facilities, d.obligors, d.sectors, d.collateral);
    expect(whole).toHaveLength(1);
    expect(whole[0]!.exposure).toBeGreaterThan(0);
    for (const dim of ["Sector", "Product", "Segment", "Branch"] as const) expect(collateralReview(dim, d.facilities, d.obligors, d.sectors, d.collateral).length).toBeGreaterThan(0);
  });
});
