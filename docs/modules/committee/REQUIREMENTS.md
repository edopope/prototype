# Committee (MCC / BCC secretariat) — requirements

## PRD references / review refs
- PRD §6.1.2 (tiers 7 and 8: MCC and BCC limits). Prototype review of 15 Dec 2026: MCC-1..4, BCC-1, E6.
- Open questions: `docs/OPEN-QUESTIONS.md`, section "MCC / BCC secretariat" (items 1-9).

## Scope
Secretariat tooling for the Management Credit Committee and Board Credit Committee: queue of credits awaiting committee, meetings with agenda and memo packs, approval by circulation to members by e-mail, minutes upload with mock OCR of conditions, shared approval-condition tracker.
Out of scope (not built): voting, quorum, attendance, dissent adjudication, routing of the committee decision through the Operations workflow.

## User stories
- As an MCC or BCC secretariat officer I see credits at stage Approval routed to my committee.
- I schedule a meeting, sequence the agenda, collate the memo pack and send the notice.
- I open an approval by circulation; each member receives a personal link and answers without an account.
- I upload minutes; proposed conditions are confirmed or rejected; confirmed conditions are tracked to "Met".
- As a committee member (mcc / bcc) I can see committee work through origination; secretariat cannot vote or approve.

## Business rules
| Rule key | Meaning | Default |
|---|---|---|
| `committee.mccThresholdNgn` | Above this amount a credit goes to BCC, else MCC | 10,000,000,000 |
| `committee.memoPackItems` | Standard memo pack documents per agenda item | 4 documents |
| `committee.conditionCues` | Minutes cues the mock OCR proposes as conditions | subject to, condition, must, shall, prior to |
| `committee.conditionRepeats` | Repeat options for recurring conditions | Monthly, Quarterly, Annually |

Circulation closes when every member has responded: any Decline gives "Not approved", any conditional approval gives "Approved with conditions", else "Approved" (logic in code, see gaps).

## Permissions and role access
Module access `committee: edit` guards every operation (`guard()` in `actions.ts`); a secretariat may act only for its own committee. `mcc-secretariat` / `bcc-secretariat`: edit. System Admin: view. Named permission keys from the catalogue: Not determined from code (prototype uses module Area/Level).

## Operations workflows
No operation type is registered in `platform.ts` for this module. Committee decisions are not routed through the Operations workflow (known gap).

## Notifications (templates)
`committee.notice`, `committee.circulation`, `committee.minutes`, `committee.condition-met`. External members are mailed through the notification outbox ("Queued (demo — not sent)").

## Events and hook points
Events: `committee.meeting.scheduled`, `.agenda.sequenced`, `.memo-pack.collated`, `.notice.sent`, `.circulation.opened`, `.circulation.opened-by-member`, `.circulation.responded`, `.circulation.closed`, `.minutes.uploaded`, `.condition.proposed|confirmed|rejected|added|met`.
Hooks (before, can veto): `committee.notice.before`, `committee.circulation.before`, `committee.condition.met.before`.

## Integration points
- E-mail / notification service: meeting notices and circulation links (outbound, on send).
- OCR / extraction provider for minutes: mock reader only; provider not chosen.
- Entry in `docs/integration-points.md`: Not determined from code.

## Open questions
See OPEN-QUESTIONS.md "MCC / BCC secretariat": routing ceiling, queue scope, circulation closing rule, member token security, OCR provider, secretariat authority, condition tracker feeding offer letters and disbursement.

## Known gaps
- Voting, quorum and Operations-workflow routing of the committee decision not built.
- Circulation outcome does not feed the application approval step.
- Conditions do not block disbursement or feed the offer letter.
- Response token is demo-grade (not signed, expiring or single-use).
