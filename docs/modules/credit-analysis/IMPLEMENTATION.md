# Credit Analysis (360 RAR) — Implementation

## Design
`rating.ts` holds pure functions (`bandScore`, `weightedScore`, `ratingBreakdown`) and registers the rating rules. The obligor score is the mean of the four cardinal-point scores. The transaction score is a weighted mean of linear 1-10 bands over the facts that exist; absent facts leave the average. The overall rating blends both with rule weights and falls back to the obligor score while the transaction score is unavailable (`transactionPending`). `canSeeAggregateScore(roleId)` reads the roles rule. `RatingBreakdownCard` shows an info alert instead of the aggregates to excluded roles.

## Files and entry points
| File | Role |
|---|---|
| `src/modules/credit-analysis/rating.ts` | Rating breakdown logic and rules |
| `src/modules/credit-analysis/rating-card.tsx` | `RatingBreakdownCard` (also used by `origination/application/cpm-view.tsx`) |
| `logic.ts`, `parameters.ts`, `data.ts` | 360 RAR scoring, parameters, demo data |
| `actions.ts`, `platform.ts` | Submit actions; rules, operations, events, hooks, templates |
| `store.ts`, `shared.tsx`, `assessment/*`, `pages/*` | State and screens |

## Routes
`/credit-analysis`, `/credit-analysis/assessment?id=`, `/credit-analysis/requests`, `/credit-analysis/benchmarks`, `/credit-analysis/sector-corpus`, `/credit-analysis/share-of-wallet`.

## Data model
`store.ts` is a persisted zustand store (assessment overrides carrying `approvedBy` and `operationId`). The rating breakdown is derived, not stored. Types: `TransactionFacts`, `RatingComponent`, `RatingBreakdown`.

## Rule keys
See REQUIREMENTS.md. Rating keys come from `ratingRuleKey` in `rating.ts`; the rest are in `platform.ts`.

## Role access
`src/lib/rbac/roles.ts`: `credit-analysis` edit for `credit-analyst`; view for account officer, BDM, group head, directorate head, risk oversight roles (CRO, Head of Risk) and the MCC/BCC secretariats (whose nav hides it). Aggregate-score visibility is the rule above, not a role-name check.

## Tests
`rating.test.ts`: obligor score as mean of four points; fallback to the obligor score; overall rating from both scores with rule weights; linear bands in both directions with clamping; weighted mean ignores missing scores. No test covers `canSeeAggregateScore` or the card.

## Status
Rating breakdown implemented (prototype). Other tabs pre-existing.

## Tech debt
TD-120 (scale literal), TD-121 (equal weighting only), TD-122, TD-123. Rating demo defaults (`transactionBandDefaults`, 50/50 weights) are rules; no TECH-DEBT row exists for them.
