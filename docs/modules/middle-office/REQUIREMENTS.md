# Middle office — requirements

## PRD references / review refs
PRD §4.1 (Middle office verifications), §6.5. Review of 15 Dec 2026: MOO-1, MOO-2, MOO-3, AO-2. Open questions MOO-1..3.

## Scope
Independent verification of collateral valuations (verification queue), exposure and limit utilisation verification per credit request, CMO / MOO gate view per open application with "sits with", and an onboarding register for market traders and IDF / PO-finance companies.

## User stories
- As Middle Office officer I verify or query a request's exposure against the single-obligor limit.
- I see CMO (collateral management) and MOO gate status and who the request sits with.
- I submit, KYC-verify, approve or reject onboarding of market traders and IDF / PO-finance companies.
- As account officer or BDM I see gates of my own requests only.

## Business rules
| Rule key | Default |
|---|---|
| `middle-office.exposure.warnPct` | 90 |
| `middle-office.exposure.breachPct` | 100 |
| `middle-office.exposure.staleDays` | 30 |
| `middle-office.exposure.minReasonLength` | 5 |
| `middle-office.exposure.notifyRoles` | head-of-risk, loan-review-officer |
| `middle-office.gates.openStages` | Documents through Disbursement |
| `middle-office.onboarding.minReasonLength` | 5 |
| `middle-office.onboarding.notifyRoles` | head-of-risk, account-officer |

Limit = `platform.shareholdersFundsNgn` x `origination.singleObligorPct` / 100.

## Permissions and role access
Module `middle-office`: `middle-office-officer` edit; System Admin edit; `collateral-officer` and credit-risk / front-office roles view ("Application gates"). Named permission keys: Not determined from code.

## Operations workflows
None registered. Onboarding approval is a direct status step (MOO-3 asks whether it needs four-eyes).

## Notifications
`middle-office.exposure-verified`, `middle-office.onboarding-update`, sent to the roles in the rules above.

## Events and hook points
Events: `middle-office.exposure.verified|queried`, `middle-office.onboarding.submitted|kyc-verified|approved|rejected`. Hooks: `middle-office.exposure.verify.before|after`, `middle-office.onboarding.advance.before|after`.

## Integration points
KYC provider and core-banking exposure feed: Not determined from code (data comes from the demo db).

## Open questions
MOO-1 (thresholds, limit basis), MOO-2 (gate definitions, whether a gate blocks stage advance), MOO-3 (KYC checklist, approver, Operations workflow) in `docs/OPEN-QUESTIONS.md` "Middle office".

## Known gaps
- Gates do not block stage advancement.
- Onboarding approval is not routed through the Operations workflow.
- Exposure uses facilities in the demo db only.
