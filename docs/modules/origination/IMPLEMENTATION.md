# Loan origination — implementation

## Design
Application data lives in the shared db (`useDb`). `actions.ts` carries every command (permission via `origination.roles.*` rules, hooks, audit, events, notifications); approvals run as Operations instances (`credit.facility-approval.*`), and `syncFromOperation`, `onCreditApproved|Rejected|Returned|Cancelled` mirror the outcome onto the application. `logic.ts` holds pure rules (limit gate, engine, COP band, SLA state, covenant tagging, my-queue). Parameters are read from rules at call time via `params.ts`. `cpm.ts` assembles the 13-section credit proposal memo.

## Files and entry points
| File | Purpose |
|---|---|
| `actions.ts` | `createApplication`, `submitApplication`, `sendToAnalysis`, `completeAnalysis`, `submitForApproval`, `decideApplicationOperation`, `releaseToOffer`, `withdrawApplication`, `recordLimitGate`, `requestLimitException`, `adoptRecommendation`, `uploadDocument`, `verifyDocuments`, `emailCpm`, `addComment`, `addLibraryCondition`, `seedCreditOperations` |
| `platform.ts` | Rules, operation types, templates, events, hooks |
| `logic.ts`, `params.ts`, `cpm.ts`, `reroute.ts`, `view-models.ts`, `data.ts`, `library.ts` | Domain logic, rule readers, memo, reroute action, view models, demo data (OCR extraction, bureau), clause library |
| `application/*.tsx` | Application tabs and next-step card |
| `pages/pipeline-page.tsx`, `new-application-page.tsx`, `application-page.tsx`, `chart-flows-page.tsx`, `cpm-print-page.tsx` | Screens |

## Routes
`/origination` (pipeline; `?scope=mine|created`), `/origination/new`, `/origination/application?id=&tab=`, `/origination/chart-flows`, `/origination/cpm` (print).

## Data model
No module store of its own for applications: `Application` (stage, flow, amount, limitGate, recommendation, createdById, collateralIds, documentIds) in the shared db; extras (OCR, bureau, comments) from `data.ts`; approval state in the Operations store.

## Rule keys
All `origination.*` keys in REQUIREMENTS.md and the generated `origination.haircut.<type>` keys.

## Role access (roles.ts)
Edit: account officer, BDM and analysts' groups, CRO / board / committee member roles (labelled "Loan workflow", "MCC workflow", "BCC workflow", "Board workflow"). View: credit-admin-officer, loan review. Nav hides `/origination/new` and `/origination?scope=created` for non-initiating roles.

## Tests
`cpm.test.ts`: 13-section memo for a term loan, contingent weighting for an APG, rating breakdown or hidden aggregate, e-mail summary, aggregate score visibility by role. `reroute.test.ts`: `rerouteCheck` permits a valid reroute and rejects wrong role, stage, same owner and missing reason. Actions and engine have no tests in this folder.

## Status
Prototype. Pipeline to release built; reroute has no screen.

## Tech debt
TD-111 (haircuts duplicated), TD-113 (one operation type per route length), TD-114 (seed ₦50m literal; direct operations-store seed), TD-123 (COP band thresholds duplicated), TD-951 (no facility created for new applications). Also seen: `origination/data.ts` demo ranges for OCR confidence (0.86 to 0.995) and financial ratios; `inMyQueue` stage-to-role mapping is code; `openStages` list in `logic.ts`.
