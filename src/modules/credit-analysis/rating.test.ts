import { describe, expect, it } from "vitest";
import "@/lib/platform/registry";
import { bandScore, ratingBreakdown, weightedScore } from "./rating";

const scores = { internal: 6, comparative: 7, industry: 5, macro: 6 };

describe("rating breakdown", () => {
  it("scores the obligor as the mean of the four cardinal points", () => {
    const r = ratingBreakdown({ scores });
    expect(r.obligor.score).toBe(6);
    expect(r.obligor.components).toHaveLength(4);
  });

  it("falls back to the obligor score while the transaction score is unavailable", () => {
    const r = ratingBreakdown({ scores });
    expect(r.transaction.score).toBeNull();
    expect(r.transactionPending).toBe(true);
    expect(r.overall).toBe(6);
  });

  it("derives the overall rating from both scores with the rule weights", () => {
    const strong = ratingBreakdown({ scores }, { securityCoverPct: 150, tenorMonths: 6, copRatio: 1, limitUtilisationPct: 20 });
    expect(strong.transaction.score).toBe(10);
    expect(strong.weights.obligor + strong.weights.transaction).toBe(100);
    expect(strong.overall).toBeGreaterThan(6);
    const weak = ratingBreakdown({ scores }, { securityCoverPct: 0, tenorMonths: 120, copRatio: 0.4, limitUtilisationPct: 100 });
    expect(weak.transaction.score).toBe(1);
    expect(weak.overall).toBeLessThan(6);
  });

  it("maps bands linearly in either direction and clamps", () => {
    expect(bandScore(0, 0, 150)).toBe(1);
    expect(bandScore(150, 0, 150)).toBe(10);
    expect(bandScore(6, 120, 6)).toBe(10);
    expect(bandScore(500, 0, 150)).toBe(10);
  });

  it("averages only the scores that exist", () => {
    expect(weightedScore([{ score: 4, weight: 1 }, { score: null, weight: 1 }])).toBe(4);
    expect(weightedScore([{ score: null, weight: 1 }])).toBeNull();
  });
});
