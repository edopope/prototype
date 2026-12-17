/**
 * Rating breakdown (review items X10 / RAR-3): the obligor rating shown as an obligor score and a transaction score, each with its
 * components, and the overall rating derived from the two.
 *
 * What the PRD gives (§6.2): the four cardinal points are each scored 1-10 and averaged. That average is the OBLIGOR score; its
 * components are the four cardinal-point scores of the 360 RAR assessment (internal, comparative, industry, macro).
 *
 * What the PRD does NOT give: the components of a transaction score, their weights, the obligor / transaction weighting and the
 * score bands. They are tenant business rules (`credit-analysis.rating.*`) with clearly labelled demo defaults, and the
 * derivation is recorded as an open question (docs/OPEN-QUESTIONS.md, RAR12). Nothing here is a regulatory rule.
 *
 * Pure functions: callers pass the assessment and the transaction facts they hold.
 */
import type { RarScores } from "@/lib/data/types";
import { roles, type RoleId } from "@/lib/rbac/roles";
import { defineRules, getRule, type RuleDefinition } from "@/lib/platform/rules";
import { cardinalPoints } from "./parameters";

type Assessment = { scores: RarScores };

/** Facts of the transaction (the facility request) that the transaction score reads. Absent facts are left out of the score. */
export type TransactionFacts = {
  /** Lending value of the security as % of the amount. */
  securityCoverPct?: number | null;
  tenorMonths?: number | null;
  /** COP Ratio of the declared turnover (verified ÷ declared). */
  copRatio?: number | null;
  /** Single-obligor exposure after the request, % of the limit. */
  limitUtilisationPct?: number | null;
};

export type TransactionComponentId = "securityCover" | "tenor" | "copRatio" | "limitUtilisation";

/** Components of the transaction score: label, unit and where the fact comes from. */
export const transactionComponents: { id: TransactionComponentId; label: string; unit: string; digits: number; source: string; read: (f: TransactionFacts) => number | null | undefined }[] = [
  { id: "securityCover", label: "Security cover", unit: "% of the amount", digits: 0, source: "Lending value of the collateral register items (PRD §5.7)", read: (f) => f.securityCoverPct },
  { id: "tenor", label: "Tenor", unit: "months", digits: 0, source: "Facility request", read: (f) => f.tenorMonths },
  { id: "copRatio", label: "Turnover confidence (COP Ratio)", unit: "ratio", digits: 2, source: "Verified ÷ declared turnover (PRD §5.2)", read: (f) => f.copRatio },
  { id: "limitUtilisation", label: "Limit headroom", unit: "% of single-obligor limit used", digits: 1, source: "Portfolio-limit gate (PRD §5.6)", read: (f) => f.limitUtilisationPct },
];

export const ratingRuleKey = {
  obligorWeight: "credit-analysis.rating.weight.obligor",
  transactionWeight: "credit-analysis.rating.weight.transaction",
  componentWeight: (id: TransactionComponentId) => `credit-analysis.rating.tx.${id}.weight`,
  worst: (id: TransactionComponentId) => `credit-analysis.rating.tx.${id}.worst`,
  best: (id: TransactionComponentId) => `credit-analysis.rating.tx.${id}.best`,
} as const;

/** Demo defaults of the transaction bands: the value scored 1 (`worst`) and 10 (`best`); linear in between. Not from the PRD. */
export const transactionBandDefaults: Record<TransactionComponentId, { worst: number; best: number }> = {
  securityCover: { worst: 0, best: 150 },
  tenor: { worst: 120, best: 6 },
  copRatio: { worst: 0.4, best: 1 },
  limitUtilisation: { worst: 100, best: 20 },
};

export type RatingComponent = {
  id: string;
  label: string;
  /** The measured value, formatted; "—" when not available. */
  observed: string;
  /** 1-10; null when the fact is not available (the component then leaves the average). */
  score: number | null;
  weight: number;
  source: string;
};

export type RatingBreakdown = {
  obligor: { score: number; components: RatingComponent[] };
  transaction: { score: number | null; components: RatingComponent[] };
  /** Share of the overall rating from each score, % (sums to 100). */
  weights: { obligor: number; transaction: number };
  /** Overall rating, 1-10, derived from both scores; the obligor score alone while the transaction score is not available. */
  overall: number;
  /** True while the overall rating rests on the obligor score only. */
  transactionPending: boolean;
};

const round1 = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number) => Math.min(10, Math.max(1, n));

/** Linear score 1-10 between the value scored 1 (`worst`) and the value scored 10 (`best`); works in either direction. */
export function bandScore(value: number, worst: number, best: number): number {
  if (worst === best) return 5;
  return round1(clamp(1 + (9 * (value - worst)) / (best - worst)));
}

/** Weighted mean of the scores that exist; null when none do. A set whose weights are all 0 falls back to equal weights. */
export function weightedScore(items: { score: number | null; weight: number }[]): number | null {
  const present = items.filter((i): i is { score: number; weight: number } => i.score != null);
  if (!present.length) return null;
  const w = present.some((i) => i.weight > 0) ? present.map((i) => Math.max(0, i.weight)) : present.map(() => 1);
  const total = w.reduce((a, b) => a + b, 0);
  return round1(present.reduce((a, i, idx) => a + i.score * w[idx]!, 0) / total);
}

function format(value: number, digits: number, unit: string) {
  return `${value.toFixed(digits)} ${unit}`;
}

/** Breaks an assessment and the transaction facts into the obligor score, the transaction score and the overall rating. */
export function ratingBreakdown(a: Assessment, facts: TransactionFacts = {}): RatingBreakdown {
  const obligorComponents: RatingComponent[] = cardinalPoints.map((c) => ({
    id: c.key,
    label: `${c.direction} — ${c.label}`,
    observed: a.scores[c.key].toFixed(1),
    score: a.scores[c.key],
    weight: 1,
    source: `360 RAR cardinal point (PRD ${c.prd})`,
  }));
  const obligorScore = weightedScore(obligorComponents) ?? 0;

  const txComponents: RatingComponent[] = transactionComponents.map((c) => {
    const value = c.read(facts);
    const has = value != null && Number.isFinite(value);
    return {
      id: c.id,
      label: c.label,
      observed: has ? format(value, c.digits, c.unit) : "—",
      score: has ? bandScore(value, getRule<number>(ratingRuleKey.worst(c.id)), getRule<number>(ratingRuleKey.best(c.id))) : null,
      weight: getRule<number>(ratingRuleKey.componentWeight(c.id)),
      source: c.source,
    };
  });
  const transactionScore = weightedScore(txComponents);

  const wo = Math.max(0, getRule<number>(ratingRuleKey.obligorWeight));
  const wt = Math.max(0, getRule<number>(ratingRuleKey.transactionWeight));
  const total = wo + wt || 1;
  const weights = { obligor: Math.round((wo / total) * 1000) / 10, transaction: Math.round((wt / total) * 1000) / 10 };
  const overall = transactionScore == null ? obligorScore : round1((obligorScore * wo + transactionScore * wt) / total);
  return {
    obligor: { score: obligorScore, components: obligorComponents },
    transaction: { score: transactionScore, components: txComponents },
    weights,
    overall,
    transactionPending: transactionScore == null,
  };
}

// ---------------------------------------------------------------- rules (tenant business rules, demo defaults)

const R = (r: Omit<RuleDefinition, "module">): RuleDefinition => ({ module: "credit-analysis", ...r });
const DEMO = "demo default — not given in the PRD (RAR12)";

/** Front-office roles (account officer, BDM, group head, directorate head) do not see the aggregate scores; analyst to CRO do (AO-4 / RAR-2). */
export const AGGREGATE_SCORE_ROLES_KEY = "credit-analysis.rating.aggregateScoreRoles";
const frontOffice: RoleId[] = ["account-officer", "bdm", "group-head", "directorate-head"];

defineRules([
  R({ key: ratingRuleKey.obligorWeight, label: "Overall rating — obligor score weight", description: "Relative weight of the obligor score (the four cardinal points) in the overall rating.", category: "Rating breakdown", type: "number", default: 50, min: 0, max: 100, step: 1, source: DEMO }),
  R({ key: ratingRuleKey.transactionWeight, label: "Overall rating — transaction score weight", description: "Relative weight of the transaction score in the overall rating.", category: "Rating breakdown", type: "number", default: 50, min: 0, max: 100, step: 1, source: DEMO }),
  ...transactionComponents.flatMap((c) => [
    R({ key: ratingRuleKey.componentWeight(c.id), label: `Transaction score — ${c.label} weight`, description: `Relative weight of ${c.label.toLowerCase()} in the transaction score (0 = excluded).`, category: "Rating breakdown", type: "number", default: 1, min: 0, max: 100, step: 0.1, source: DEMO }),
    ...(["worst", "best"] as const).map((end) =>
      R({ key: ratingRuleKey[end](c.id), label: `Transaction score — ${c.label}, value scored ${end === "worst" ? "1" : "10"}`, description: `${c.label} (${c.unit}) that maps to a score of ${end === "worst" ? "1" : "10"}; linear in between.`, category: "Rating breakdown", type: "number", unit: c.unit, default: transactionBandDefaults[c.id][end], step: 0.01, source: DEMO }),
    ),
  ]),
  R({ key: AGGREGATE_SCORE_ROLES_KEY, label: "Roles that see the aggregate obligor score and overall rating", description: "Analyst to CRO see the weighted-average scores; front-office roles see the four cardinal points only (review AO-4).", category: "Rating breakdown", type: "roles", default: roles.map((r) => r.id).filter((id) => !frontOffice.includes(id)), source: "Tenant parameter (demo value)" }),
]);

/** Whether the role may see the aggregate obligor score, transaction score and overall rating. */
export function canSeeAggregateScore(roleId: RoleId | undefined): boolean {
  return Boolean(roleId && getRule<string[]>(AGGREGATE_SCORE_ROLES_KEY).includes(roleId));
}
