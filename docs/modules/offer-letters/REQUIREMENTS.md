# Offer Letters — Requirements

## PRD references and review refs
- PRD §7 (Offer Letter Engine, §7.0 merge behaviour, §7.3 clause library), §4.1, §6.1.1 steps 13-14.
- Review 15 Dec 2026: version numbers removed from the clause library and house-template screens (commit 694a145).

## Scope
Offer letters merged from the approved house template, selected clauses and obligor / facility / collateral data; Legal sign-off and issue; acceptance recording; clause library; house template management.

## User stories
- As Legal I compose a letter from approved clauses, edit wording per letter and submit it for Legal sign-off and issue.
- As Legal I propose, approve, retire and reinstate clauses and draft and approve house-template changes.
- As an account officer I present the issued letter and record the customer's acceptance.
- As a user of the library I no longer see clause or template version numbers; the template screen offers "Upload new template".

## Business rules (rule keys)
`offer-letters.validityDaysDefault`, `.validityDaysMin`, `.validityDaysMax`, `.noticeDays`, `.referencePrefix`, `.minClauseTextLength`, `.insuranceWarningDays`, `.recentAcceptanceDays`, `.contingentTemplateProducts`, `.unsecuredCollateralTypes`, `.signoffRequesterRoles`, `.legalEditorRoles`, `.acceptanceRecorderRoles`, `.libraryEditorRoles`. Defaults: see `src/modules/offer-letters/platform.ts`.

## Permissions and role access
Module key `offer-letters`: edit for Legal Officer; view for account officer, BDM and other front-office roles. Edit, sign-off requester and acceptance recorder roles are rules. Named permission keys: not determined from code.

## Operations workflows
| Operation type | Step (SLA) |
|---|---|
| `offer-letters.letter.signoff` | Legal officer (48 h); also re-issue of a lapsed offer |
| `offer-letters.clause.change` | Legal officer / Head of Risk (72 h) |
| `offer-letters.template.approve` | Legal officer / Head of Risk (72 h) |

## Notifications (templates)
`offer-letters.letter-issued`, `offer-letters.acceptance-recorded`, `offer-letters.clause-approved`, `offer-letters.template-approved`.

## Events and hook points
Events: `offer-letters.letter.{edited,submitted,issued,reissued,returned,accepted,commented}`, `offer-letters.clause.{proposed,approved,retired,reinstated,rejected}`, `offer-letters.template.{drafted,submitted,approved,returned}`.
Hooks: `signoff.submit.{before,after}`, `letter.issue.after`, `letter.edit.{before,after}`, `acceptance.record.{before,after}`, `clause.submit.{before,after}`, `template.submit.{before,after}`.

## Integration points
None found beyond document output (e-signature or document store: not determined from code). See `docs/integration-points.md`.

## Open questions
Not determined from code: no offer-letter entries found in `docs/OPEN-QUESTIONS.md` during this pass.

## Known gaps
- The version display was removed from the clause library table, clause detail and template table only. The letter page still shows "House template ... v{templateVersion}" and a per-letter "Version history" tab; the draft and approve actions on the template page still say "v{n}".
- Approved interest rate for letters without a booked facility is a demo value (TD-851); repayment wording is a code map (TD-852); acceptance clears the condition precedent identified by clause id `CP-02` (TD-853).
