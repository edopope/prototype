# Portfolio & MIS — Requirements

## PRD references and review refs
- PRD §6.6 (Portfolio & MIS), §6.6.6 reports, §6.6.7 projections, §6.6.8 plan guidance, §5.1 CBA reconciliation.
- Review 15 Dec 2026, "Scoped Portfolio & MIS, weighted averages, collateral assessment": BDM-2, GH-3, DED-2, RH-1 (scope), BDM-3, CCO-6, DED-3 (weighted averages), LR-3 (collateral assessment), X5 (reports entry).

## Scope
Dashboards, concentration, limits, sector performance, projections, annual plan, WARR and reports. The review adds user scoping by organisation unit, weighted-average rate of return, a collateral assessment and a top-level Reports entry.

## User stories
- A BDM or account officer sees only their own branch; a group head sees the group's branches with a view by BDM; a directorate head sees the directorate; other roles see the whole bank.
- Selected roles see the weighted-average risk rating (WARR) and the weighted-average rate of return.
- Selected roles see collateral coverage, last valuation date, un-perfected items and outstanding collateral by sector, product, segment, branch and whole portfolio.
- CCO, CRO and MD get a Reports entry for real-time system-generated reports.

## Business rules (rule keys)
| Key | Default |
|---|---|
| `portfolio.scope.hierarchy` | "Directorate\|Group\|Branch" entries (demo hierarchy) |
| `portfolio.scope.branchRoles` / `groupRoles` / `directorateRoles` | bdm, account-officer / group-head / directorate-head |
| `portfolio.weightedMetrics.roles` | bdm, group-head, directorate-head, cco, cro, md, head-of-risk, portfolio-mis-officer, system-admin |
| `portfolio.collateralReview.roles` | loan-review-officer, collateral-officer, cco, cro, md, head-of-risk, portfolio-mis-officer, credit-admin-officer, system-admin |
| `portfolio.collateralReview.minCoveragePct` | 100 (demo value) |
| `portfolio.reports.entryRoles` | cco, cro, md, system-admin |
| `portfolio.reporting.creditAdminOwner` | cco |
| `portfolio.feeIncomePct`, `portfolio.ccf.<product>`, `portfolio.riskWeight.<type>`, limits, ECL proxy, plan and projection factors | see `rule-keys.ts`, `platform.ts` |

## Permissions and role access
Module key `portfolio`: edit for Portfolio & MIS Officer; view for BDM, group head, directorate head, CCO, CRO, MD, Head of Risk, Loan Review, Collateral Officer and IFRS 9 roles. Named permission keys: not determined from code.

## Operations workflows
| Operation type | Steps (SLA) |
|---|---|
| `portfolio.report.release` | Head of Risk / CRO (24 h) |
| `portfolio.plan.approve` | Head of Risk review (48 h), ALCO CRO / MD (72 h) |
| `portfolio.projection.adopt` | Credit Analyst / Head of Risk / CRO (48 h) |

## Notifications (templates)
`portfolio.limit-breach`, `portfolio.limit-near-breach`, `portfolio.report-released`, `portfolio.report-returned`, `portfolio.plan-approved`, `portfolio.plan-rejected`, `portfolio.projection-adopted`.

## Events and hook points
Events: `portfolio.report.{generated,submitted,released,returned}`, `portfolio.plan.{uploaded,submitted,approved,rejected}`, `portfolio.projection.{submitted,adopted}`, `portfolio.limit.{breached,restored}`.
Hooks: `report.generate.{before,after}`, `report.submit.{before,after}`, `report.release.after`, `plan.upload.*`, `plan.submit.*`, `projection.submit.*`, `limit.alert.*`.

## Integration points
CBA reconciliation (§5.1) and report/return submission; simulated today. See `docs/integration-points.md`.

## Open questions
- Definition of "total return" and of "outstanding collateral" (noted in `scope.ts` and `collateral-review.ts`; confirm with Credigit).
- Layout of the group-head view is to be confirmed with Credigit.

## Known gaps
- The 100% minimum collateral cover is a demo value.
- The hierarchy is a demo rule.
- Scope narrows facilities, obligors and applications only; whether every figure on every page honours it: not determined from code.
