# Credit Analysis (360 RAR) — Requirements

## PRD references and review refs
- PRD §6.2 (360 Risk Assessment Rating, four cardinal points scored 1-10), §6.2.6 life-cycle gating, §6.2.8 industry life-cycle, §6.2.9 share of wallet, §6.2.10 peer benchmarking, §6.2.12 interpretive bands, §6.1.4 COP confidence overlay.
- Review 15 Dec 2026: X10 / RAR-1..3 (rating breakdown), AO-4 / RAR-2 (aggregate score visibility).
- Open questions: RAR3, RAR4, RAR12 in `docs/OPEN-QUESTIONS.md`.

## Scope
Per-obligor 360 RAR assessment (overview, parameters, peers, trend, advisory tabs), requests list, benchmarks, sector corpus and share of wallet. The review adds the rating breakdown: an obligor score, a transaction score and an overall rating.

## User stories
- As a credit analyst I see the obligor score (mean of the four cardinal points), the transaction score (security cover, tenor, COP ratio, limit headroom) and the overall rating, with each component's source.
- As an account officer, BDM, group head or directorate head I see the four cardinal points but not the aggregate scores.
- As a credit analyst I submit enrichment changes, advisory notes and life-cycle gating overrides for approval.

## Business rules (rule keys)
| Key | Default | Note |
|---|---|---|
| `credit-analysis.rating.weight.obligor` / `.transaction` | 50 / 50 | Overall weighting; demo default |
| `credit-analysis.rating.tx.<component>.weight` | 1 | Components: securityCover, tenor, copRatio, limitUtilisation |
| `credit-analysis.rating.tx.<component>.worst` / `.best` | cover 0/150, tenor 120/6, COP 0.4/1, utilisation 100/20 | Value scored 1 and 10; linear between; demo default |
| `credit-analysis.rating.aggregateScoreRoles` | all roles except account-officer, bdm, group-head, directorate-head | Who sees aggregate scores |
| `credit-analysis.weightingScheme` | equal | Only option today (TD-121) |
| `credit-analysis.band.*`, `cop.*`, `peer.*`, `trend.*`, `lifeCycle.*`, `gating.*`, `advisory.*`, `enrichment.minRationale`, `staleAfterDays`, `sow.highSharePct` | see `platform.ts` | Registered in `src/modules/credit-analysis/platform.ts` |

## Permissions and role access
Module key `credit-analysis`: edit for Credit Analyst; view for most front-office and risk roles. Named permission keys: not determined from code (the prototype gates by module access and rules).

## Operations workflows
| Operation type | Default step | SLA |
|---|---|---|
| `rar.enrichment-change` | Second analyst / CCO review | 24 h |
| `rar.advisory-signoff` | Second analyst / CCO sign-off | 24 h |
| `rar.gating-override` | CCO / CRO override | 48 h |

## Notifications (templates)
`credit-analysis.posture-changed`, `credit-analysis.advisory-ready`, `credit-analysis.defensive-referral`, `credit-analysis.gating-override-approved`. Recipient roles are rules (`credit-analysis.notify.*`).

## Events and hook points
Events: `credit-analysis.enrichment.{submitted,applied,rejected}`, `assessment.refreshed`, `posture.changed`, `advisory.{submitted,signed-off,rejected}`, `gating-override.{requested,approved,rejected}`.
Hooks: `enrichment.submit.{before,after}`, `enrichment.apply.after`, `assessment.refresh.{before,after}`, `advisory.submit.{before,after}`, `gating-override.submit.{before,after}`, `posture.change.after`.

## Integration points
Peer, sector and share-of-wallet data are generated demo data. See `docs/integration-points.md`. Which connector owns each feed: not determined from code.

## Open questions
- RAR12: transaction-score components, weights, bands and obligor/transaction weighting are not in the PRD.
- RAR4: per-parameter weights and value-to-score bands.
- RAR3: COP dampening amounts.

## Known gaps
- Rating weights, band ends and the 50/50 weighting are demo values.
- The overall rating equals the obligor score wherever the caller supplies no transaction facts.
- The 1-10 scale is a literal (TD-120).
