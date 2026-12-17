# Disbursement — Implementation

## Design
`queue.ts` is pure. `queueStage(request, product, contingentProducts)` maps request state to a stage: status "Awaiting authorisation" gives "Awaiting checker"; "Authorised" without a CBA reference gives "Awaiting CBA posting"; authorised with a reference gives "Released" for contingent products or "Disbursed" for funded facilities; other statuses give no stage. `stageDefinitions` supplies the meaning shown on the Stages tab. `planBatchApproval` splits open requests into eligible and excluded (own preparation, initiator or recommender, step-up required, no open request). Each eligible item still carries its Operations `operationId`, so every item is decided individually through the workflow. The page shows a Maker the reduced queue (obligor, facility type, amount, tenor, action) when the user is a Maker and not a Checker.

## Files and entry points
| File | Role |
|---|---|
| `src/modules/disbursement/queue.ts` | Stage labels, batch plan |
| `src/modules/disbursement/actions.ts` | `prepareDisbursement` (hooks, save, submit operation) and related actions |
| `src/modules/disbursement/platform.ts` | Rules, `disbursement.authorise` operation, events, hooks, template |
| `src/modules/disbursement/store.ts` | Persisted requests; `conflictedPeople` |
| `src/modules/disbursement/pages/disbursement-page.tsx` | Queue, stages tab, batch action |

## Routes
`/disbursement` (`?facility=` deep link).

## Data model
`Disbursement`: id, facilityId, obligorId, amount, currency, beneficiary account number and name, valueDate, narration, status (Awaiting authorisation, Authorised, Returned to maker, Rejected, Withdrawn), maker and checker ids and names, `stepUpVerified`, `cbaReference`, `operationId`. Stored as `credigit.ser.disbursement`; seeded history derived from facilities.

## Rule keys
`disbursement.accountNumberLength`, `disbursement.makerRoles`, `approvals.stepUpThresholdNgn`.

## Role access
`roles.ts`: `disbursement` edit for `disbursement-maker` and `disbursement-checker`; view for `credit-admin-officer`. Page distinguishes `isMaker` and `isChecker` from the rule and `checkerRoles()`.

## Tests
`queue.test.ts`: maps request state to the four stage labels; every stage has a definition; batch includes maker-processed items and excludes the checker's own; excludes initiator or recommender; leaves high-value items for individual step-up; ignores items not awaiting the checker; carries the operation id.

## Status
Queue, stages and batch approval implemented (prototype).

## Tech debt
TD-857 (simulated CBA reference), TD-858 (step-up OTP accepts any 6 digits). Literal seen: the Checker step SLA of 8 hours in `platform.ts` `defaultSteps`; `contingentProducts` constant in `credit-admin/common`.
