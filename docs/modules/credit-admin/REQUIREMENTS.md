# Credit administration — requirements

## PRD references / review refs
PRD §6.3.1 (facility register, application-type register), §6.3.2 (waivers, deferrals, delegated tolerance), CRMS reporting to the CBN, credit files. Review of 15 Dec 2026: CAD-3 (deferrals and waivers log), PA-1 (reroute), CCO-5. Open questions CAD-3, PA-1 in `docs/OPEN-QUESTIONS.md`.

## Scope
Facility register with conditions precedent (CP) checklist and release for disbursement, waivers / deferrals / sanctions for breach, a log of deferrals and waivers, CRMS desk (searches, batches, exceptions), credit files checklist per obligor.

## User stories
- As Credit Admin Officer I confirm or reopen conditions precedent and request release of a facility file for disbursement.
- I raise a waiver, deferral or sanction; it is approved by the original tier or, within tolerance, by Credit Administration.
- I log a deferral or waiver already agreed, clear or decline it, and get reminders before expiry.
- I request CRMS searches, submit CRMS batches and resolve exceptions.
- I keep the credit file checklist (including 360 RAR and call-report staleness) up to date.

## Business rules
| Rule key | Default |
|---|---|
| `credit-admin.delegatedMaxDeferralDays` | 30 |
| `credit-admin.delegatedCategories` | Documentation, ... |
| `credit-admin.delegatedApproverRoles` | credit-admin-officer |
| `credit-admin.waiverReminderDays` | 7 |
| `credit-admin.defaultDeferralDays` | 14 |
| `credit-admin.minReasonLength` | 10 |
| `credit-admin.waiverLogRoles` | credit-admin-officer, ... (legal officer, System Admin per OQ CAD-3) |
| `credit-admin.requesterRoles` / `.cpConfirmerRoles` | credit-admin-officer, ... |
| `credit-admin.crmsRecentWindowDays` | 30 |
| `credit-admin.crmsReportingCadence` | monthly |
| `credit-admin.rarStalenessDays` / `.callReportStalenessDays` | 180 / 180 |

## Permissions and role access
Module `credit-admin`: `credit-admin-officer` edit; System Admin, `legal-officer`: view. Action roles come from the rules above (`waiverLogRoles`, `requesterRoles`, `cpConfirmerRoles`). Named permission keys: Not determined from code.

## Operations workflows (platform.ts)
| Type | Purpose |
|---|---|
| `credit-admin.waiver` | Waive or defer an approved condition; step "Approving tier (or delegated tolerance)" (tier roles plus credit-admin-officer, 48h) |
| `credit-admin.sanction` | Sanction for breach |
| `credit-admin.release` | Release facility file for disbursement |
| `credit-admin.crms-batch` | CRMS batch submission |
Also a decide-before hook `credit-admin.waiver-tier-check` and an on-closed subscriber `credit-admin.on-operation-closed`.

## Notifications
`credit-admin.waiver-decided`, `credit-admin.waiver-logged`, `credit-admin.waiver-expiring`, `credit-admin.file-released`, `credit-admin.crms-batch-submitted`.

## Events and hook points
Events: `credit-admin.cp.confirmed|reopened`, `.waiver.requested|approved|declined|closed|logged|cleared|log-declined|expired|reminded`, `.sanction.routed`, `.facility.release-requested|released`, `.crms.search-requested|result-received|batch-submitted|exception-resolved`, `.credit-file.updated`.
Hooks: `credit-admin.cp.confirm`, `.waiver.log`, `.waiver.submit`, `.release.submit`, `.crms.batch`, `.credit-file.update` (each before / after).

## Integration points
CRMS (CBN) searches and batch reporting: simulated connector (`crms.ts` `simulateCrms`, TD-855). Operational Risk loss event for sanctions: simulated (TD-854). Entry in `docs/integration-points.md`: Not determined from code.

## Open questions
CAD-3 (logging needs second-person approval?), PA-1 (screen entry for reroute), CCO-5 (ownership of credit admin reporting line).

## Known gaps
- Waiver logging (`logWaiver`) is not routed through Operations.
- Reroute (origination / credit-admin) has no screen.
- My queue / My applications tabs are not merged into credit-admin views.
- Facility is not booked for applications created in the prototype (TD-951).
