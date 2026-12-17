# Disbursement — Requirements

## PRD references and review refs
- PRD §4.1 and §4.2 (Domestic Operations maker-checker, step-up above threshold), §6.1.1 steps 14-15 (conditions to release), §5.1 (CBA posting).
- Review 15 Dec 2026, "Legal module and disbursement batch": maker queue content, checker "Approve all" batch, stage labels.

## Scope
Maker prepares a disbursement within the approved amount; a different Checker authorises it. Includes the Maker's reduced queue, the Checker's batch approval, and four stage labels for queue items.

## User stories
- As a Disbursement Maker I see a queue of obligor, facility type, amount and tenor with a "Prepare" action.
- As a Disbursement Checker I review and authorise requests, singly or with "Approve all" for eligible items.
- As a Checker I cannot approve my own preparation, nor a facility I initiated or recommended.
- As any viewer I see where an item stands: Awaiting checker, Awaiting CBA posting, Released (contingent) or Disbursed (funded).

## Business rules (rule keys)
| Key | Note |
|---|---|
| `disbursement.accountNumberLength` | Beneficiary account digits (NUBAN) |
| `disbursement.makerRoles` | Roles that prepare disbursements |
| `approvals.stepUpThresholdNgn` | Above it the Checker re-authenticates; such items are excluded from the batch |
Contingent products that end at "Released" come from `contingentProducts` in `credit-admin/common` (not a rule; see Known gaps).

## Permissions and role access
Module key `disbursement`: edit for `disbursement-maker` and `disbursement-checker`; view for `credit-admin-officer`. Maker and checker role lists are resolved from rules and role definitions. Named permission keys: not determined from code.

## Operations workflows
| Operation type | Step (SLA) |
|---|---|
| `disbursement.authorise` | Checker authorisation, role `disbursement-checker` (8 h); four-eyes against the Maker and the initiator / recommender |

## Notifications (templates)
`disbursement.authorised` (to the Maker, the relationship manager and Credit Administration).

## Events and hook points
Events: `disbursement.request.{prepared,authorised,returned,rejected,withdrawn}`, `disbursement.batch.approved`, `disbursement.facility.activated`.
Hooks: `disbursement.prepare.{before,after}`, `disbursement.authorise.after`, `operations.decide.before`.

## Integration points
CBA posting on authorisation (PRD §5.1): simulated reference `CBA/DSB/nnnnnn` (TD-857). See `docs/integration-points.md`.

## Open questions
Not determined from code: no disbursement entries found in `docs/OPEN-QUESTIONS.md` during this pass.

## Known gaps
- The legal hard-copy check is not a blocking disbursement gate.
- Step-up OTP check accepts any 6 digits (TD-858).
- Checker batch eligibility relies on the step-up threshold rule; the contingent-product list is a code constant.
- CBA posting is simulated and activates the facility immediately.
