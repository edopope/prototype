# Committee — implementation

## Design
Client-side zustand store; operations in `actions.ts` follow one pattern: guard (module access `committee: edit`, own committee only), validate, optional before-hook, state write, `auditAs`, `publish`, `notify`. Platform registrations are in `platform.ts`. Backend seam: each action becomes an API mutation; circulation tokens and e-mail come from the server.

## Files and entry points
| File | Purpose |
|---|---|
| `src/modules/committee/store.ts` | State (`credigit.ser.committee`) |
| `src/modules/committee/actions.ts` | `scheduleMeeting`, `sequenceAgenda`, `sendNotice`, `openCirculation`, `findMemberByToken`, `markOpened`, `respondByToken`, `readConditions`, `uploadMinutes`, `decideProposal`, `addCondition`; helpers `committeeFor`, `committeeOfRole`, `responsePath` |
| `src/modules/committee/platform.ts` | Rules, events, hooks, 4 templates |
| `src/modules/committee/pages/committee-pages.tsx` | Queue, Meetings, Circulation, Minutes, Conditions pages |
| `src/modules/committee/pages/response-page.tsx` | Public one-member response page |

## Routes
`/committee` (queue), `/committee/meetings`, `/committee/circulation`, `/committee/minutes`, `/committee/conditions` under `src/app/(app)/committee/`; public `/committee-response/?token=`. Nav in `src/lib/nav.ts`.

## Data model
`CommitteeState = { meetings, circulations, minutes, conditions }`. Meeting: committee, date, venue, status (Scheduled / Notice sent / Held), agenda items with memoPack, memberEmails. Circulation: members with token, sentAt, openedAt, respondedAt, response, comment; status Open / Closed; outcome. Minutes: text, proposals (Proposed / Confirmed / Rejected). Condition: owner, dueDate or repeat, source ("Minutes (OCR)" or "Manual"), status Open / Met.

## Rule keys
`committee.mccThresholdNgn`, `committee.memoPackItems`, `committee.conditionCues`, `committee.conditionRepeats`.

## Role access (roles.ts)
`mcc-secretariat`, `bcc-secretariat`: `committee: edit`, origination and credit-analysis view; nav hides operations, origination, credit-analysis, settings; labels "MCC workflow" / "BCC workflow". `system-admin`: `committee: view`. Member roles `mcc` / `bcc` have no `committee` module entry (origination edit, labelled "MCC workflow" / "BCC workflow").

## Tests
`committee.test.ts`: routing above the ceiling goes to BCC; full flow (meeting, agenda, notice, circulation by token, minutes, conditions) with audit entries and events; roles without edit access and the wrong committee are refused.

## Status
Prototype. Secretariat flow complete; decision-making not built.

## Tech debt
No TD ids for this module. Literals seen: ID generator uses `Date.now() % 1_000_000`; circulation closing rule and outcome strings are code; token built from a simple `hash()`; e-mail validation is a regex literal.
