# Portfolio & MIS — Implementation

## Design
Scoping is a pure resolver over business rules: `resolvePortfolioScope(roleId, branch)` returns a level (`bank | directorate | group | branch`) and the branch list; `scopeSpine` narrows facilities (by branch), obligors (by branch) and applications (by obligor). `weightedReturn` weights the facility rate by funded balance and adds the annual fee-income rule over the approved amount for total return. `collateralReview(dimension, ...)` groups live facilities and computes lendable value (market value after haircut, shared equally across the live facilities an item secures), coverage, latest valuation date, un-perfected items, overdue revaluations and uncovered exposure.

## Files and entry points
| File | Role |
|---|---|
| `src/modules/portfolio/scope.ts` | Scope resolution, `scopeSpine`, `weightedReturn` |
| `src/modules/portfolio/collateral-review.ts` | Collateral assessment |
| `selectors.ts`, `data.ts`, `hooks.ts` | Derived figures, demo data, `usePortfolioModel` and limit monitor |
| `rule-keys.ts`, `platform.ts` | Rule keys and registrations |
| `store.ts` | Persisted report runs, plan versions, adoptions, limit status |
| `pages/*` | dashboards, concentration, limits, sector-performance, projections, annual-plan, reports, warr |

## Routes
`/portfolio`, `/portfolio/concentration`, `/portfolio/limits`, `/portfolio/sector-performance`, `/portfolio/projections`, `/portfolio/annual-plan`, `/portfolio/reports`, `/portfolio/warr`.

## Data model
`store.ts`: `ReportRun` (status Generating to Released), plan versions with `PlanStatus`, AI-output adoptions, last limit status. Approval outcomes are written only by Operations `apply` / `onReject` handlers.

## Rule keys
See REQUIREMENTS.md and `rule-keys.ts` (`PARAM_RULES`, `PORTFOLIO_RULES`, `ccfRuleKey`, `riskWeightRuleKey`).

## Role access
`roles.ts`: `portfolio` edit for `portfolio-mis-officer`; view for loan review, collateral officer, IFRS 9 roles, BDM, group head, directorate head, CCO, CRO, Head of Risk. Scope, weighted metrics, collateral and Reports entry visibility are rule-driven (`dashboards-page.tsx` reads the rules), not role-name checks.

## Tests
`scope.test.ts`: BDM to own branch; group head to group; directorate head to directorate; CRO, CCO, MD bank-wide; spine narrowing; weighted rate by funded balance (total return at least the rate); collateral review for the whole portfolio and each dimension. No test for the Reports entry rule.

## Status
Scope, weighted averages, collateral assessment and Reports entry implemented (prototype).

## Tech debt
TD-501 to TD-506 (100% risk-weight fallback, simulated recon break, projection constants, CBN sector map, report catalogue, simulated latency). Not yet logged: default org hierarchy and the 100% minimum-coverage default.
