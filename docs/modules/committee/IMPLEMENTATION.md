# Committee — implementation

- Store: `src/modules/committee/store.ts` (`credigit.ser.committee`). Operations: `actions.ts` (permission check on module access `committee: edit`, audit via `auditAs`, event via `publish`, notify). Registrations: `platform.ts`.
- Pages: `pages/committee-pages.tsx` (queue, meetings, circulation, minutes, conditions), `pages/response-page.tsx` (public, `/committee-response/?token=`).
- Routes: `/committee`, `/committee/meetings`, `/committee/circulation`, `/committee/minutes`, `/committee/conditions`.
- Rules: committee.mccThresholdNgn, committee.memoPackItems, committee.conditionCues, committee.conditionRepeats.
- Test: `committee.test.ts` (full flow, audit and events). Seed: secretariat demo users are appended without random draws.
- Status: prototype; see open questions for what is not built.
