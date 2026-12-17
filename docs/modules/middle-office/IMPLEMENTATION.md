# Middle office — implementation

## Design
`logic.ts` holds pure functions (exposure row, gate derivation, scope, onboarding path). `hooks.ts` derives gate rows from applications, facilities, collateral and the collateral verification view. `service.ts` holds commands (guard `middle-office: edit`, hook, audit, event, notify).

## Files and entry points
| File | Purpose |
|---|---|
| `src/modules/middle-office/logic.ts` | `exposureRow`, `utilisationLevel`, `gateFor`, `gateScope`, `itemsOf`, `nextOnboardingStatus` |
| `src/modules/middle-office/hooks.ts` | `useGateRows` |
| `src/modules/middle-office/service.ts` | `recordExposureCheck`, `submitOnboarding`, `advanceOnboarding` |
| `src/modules/middle-office/store.ts` | `credigit.ser.middle-office` (version 1) |
| `src/modules/middle-office/platform.ts` | Rules, events, hooks, 2 templates |
| `pages/gates-page.tsx`, `verification-page.tsx`, `exposure-page.tsx`, `onboarding-page.tsx` | Screens |

## Routes
`/middle-office` (CMO / MOO gates), `/middle-office/verification`, `/middle-office/exposure`, `/middle-office/onboarding`.

## Data model
`{ stamps: Record<applicationId, ExposureStamp>, onboarding: OnboardingRecord[] }`. Stamp: status Verified / Queried, by, at, exposureNgn, limitNgn, note. Onboarding: id, name, kind, rcNumber, status (Submitted / KYC verified / Approved / Rejected), history. Seeded with three demo counterparties (ONB-1001..1003).

## Rule keys
All `middle-office.*` keys listed in REQUIREMENTS.md.

## Role access (roles.ts)
`middle-office-officer`: `middle-office: edit`, collateral edit, portfolio view; nav hides operations and collateral. `collateral-officer`: `middle-office: view`, label "Application gates", hides verification, exposure and onboarding pages. Credit-risk and front-office roles: view with the same page hiding and label. System Admin: edit.

## Tests
`middle-office.test.ts`: exposure row (live exposure; closed and own-application facilities ignored), near / over limit from rules, stale stamps; gate derivation and "sits with" precedence; gate scope per role; onboarding path; actions assert permission refusal, stamp, audit, events, query reason, onboarding reject reason.

## Status
Prototype, complete for its scope.

## Tech debt
No TD ids. Literals seen: demo seed register entries (ONB-1001..1003); all thresholds are demo rule values (MOO-1); the gate "sits with" precedence is code.
