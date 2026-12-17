# Committee (MCC / BCC secretariat) — requirements

Source: prototype review of 15 Dec 2026 (MCC-1..4, BCC-1, E6); PRD §6.1.2 (tiers 7 and 8).

- Roles: `mcc-secretariat`, `bcc-secretariat` (edit), `mcc` / `bcc` members (view). Secretariat cannot vote or approve.
- Queue: credits at stage Approval, routed by rule `committee.mccThresholdNgn`.
- Meetings: schedule, sequence agenda, collate memo pack, send notice.
- Approval by circulation: members by e-mail, per-member sent / opened / responded, one-member token response page.
- Minutes: upload, mock OCR proposes conditions, secretariat confirms or rejects.
- Conditions: shared tracker, owner, due date or repeat, mark met.
- Events: `committee.*` (see platform.ts). Hook points: `committee.notice.before`, `committee.circulation.before`, `committee.condition.met.before`.
- Notifications: committee.notice, committee.circulation, committee.minutes, committee.condition-met.
- Open questions: docs/OPEN-QUESTIONS.md, section "MCC / BCC secretariat".
