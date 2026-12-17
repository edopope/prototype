import { describe, expect, it } from "vitest";
import { coverage, insuranceStatus, revaluationDue, revaluationOverdue } from "./cover";

const now = new Date("2026-12-15T00:00:00Z");

describe("insuranceStatus", () => {
  it("classifies valid / expiring / expired / none", () => {
    expect(insuranceStatus("2027-06-01", now, 30)).toBe("valid");
    expect(insuranceStatus("2026-12-31", now, 30)).toBe("expiring");
    expect(insuranceStatus("2026-12-01", now, 30)).toBe("expired");
    expect(insuranceStatus(undefined, now, 30)).toBe("none");
  });
});

describe("revaluation", () => {
  it("adds the cycle to the valuation date", () => {
    expect(revaluationDue("2023-12-15", 36).getFullYear()).toBe(2026);
  });
  it("flags overdue after the cycle", () => {
    expect(revaluationOverdue("2023-06-01", 36, now)).toBe(true);
    expect(revaluationOverdue("2024-06-01", 36, now)).toBe(false);
  });
});

describe("coverage", () => {
  it("counts only perfected collateral and computes shortfall", () => {
    const r = coverage([{ adjusted: 60, eligible: true }, { adjusted: 50, eligible: false }], 100, 100);
    expect(r.collateralValue).toBe(60);
    expect(r.ineligibleValue).toBe(50);
    expect(r.coveragePct).toBe(60);
    expect(r.shortfall).toBe(40);
    expect(r.status).toBe("shortfall");
  });
  it("is covered at or above the minimum", () => {
    expect(coverage([{ adjusted: 150, eligible: true }], 100, 125).status).toBe("covered");
  });
  it("is unsecured without collateral", () => {
    expect(coverage([], 100, 100).status).toBe("unsecured");
  });
});
