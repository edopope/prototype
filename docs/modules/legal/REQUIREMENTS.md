# Legal — requirements

## PRD references / review refs
PRD §6.5 (documents, perfection). Review of 15 Dec 2026: Legal module and disbursement batch; open questions LEG-1, DC-1, CAD-3 (waivers log).

## Scope
Queues for the Legal Officer: security review landing, document review (verify or reject), collateral documents to verify, search and property documents (legal search not Clean), expired valuation reports, executed-document hard-copy check at the disbursement gate, and a pointer to the deferrals and waivers log.

## User stories
- As Legal Officer I verify or reject documents (rejection needs a reason) and the uploader is notified.
- I confirm the hard copy of executed documents (offer letter, board resolution, title document).
- I see collateral whose legal search is not clean and valuations past their revaluation date.
- As Credit Admin Officer I view legal queues read-only.

## Business rules
| Rule key | Meaning | Default |
|---|---|---|
| `legal.executedDocumentKinds` | Document kinds needing hard-copy check | Offer letter, Board resolution, Title document |
| `legal.minReasonLength` | Minimum characters for a rejection reason | 5 |

## Permissions and role access
Module access `legal`: `legal-officer` edit (`canActLegal`), `credit-admin-officer` view. Named catalogue permission keys: Not determined from code.

## Operations workflows
None registered in `platform.ts`. Document verification and hard-copy check are direct actions, not routed through the Operations workflow.

## Notifications
Template `legal.document.decided` (to the document uploader). No notification on hard-copy check.

## Events and hook points
Events: `legal.document.verified`, `legal.document.rejected`, `legal.hardcopy.checked`. Hooks: `legal.document.review.before` (veto or enrich), `legal.document.review.after`.

## Integration points
None recorded. Document storage / e-signature: Not determined from code.

## Open questions
LEG-1 (which kinds are executed documents), DC-1 (hard-copy check as blocking gate), CAD-3 (second-person approval for waivers), all in `docs/OPEN-QUESTIONS.md` ("Legal module and disbursement batch"; credit-admin section).

## Known gaps
- Hard-copy check is not a blocking disbursement gate; `gateBlocked` exists in `logic.ts` but is not wired to disbursement.
- Waiver logging is not routed through the Operations workflow.
- `confirmHardCopy` writes audit and event but sends no notification and runs no before-hook.
