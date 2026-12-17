# Credit administration — implementation

## Design
Actions in `actions.ts` wrap store writes with audit (`auditAs`), events, hooks and notifications. Approval-bearing requests (waiver, sanction, release, CRMS batch) are registered Operations types in `platform.ts`; the handlers update the module store when the operation closes. `logic.ts` derives facility rows and CP checklists; `tracking.ts` is pure state logic for logged waivers.

## Files and entry points
| File | Purpose |
|---|---|
| `src/modules/credit-admin/actions.ts` | `setConditionStatus`, `submitWaiver`, `closeWaiver`, `sendExpiryReminders`, `requestRelease`, `submitCrmsBatch`, `logCrmsSearch`, `resolveCrmsException`, `setCreditFileItem`, `logWaiver`, `clearLogged`, `declineLogged`, `sweepExpiredLogged` |
| `src/modules/credit-admin/platform.ts` | Rules, 4 operation types, decide hook, templates, events, hook points |
| `src/modules/credit-admin/store.ts` | `useCreditAdminStore` (persisted) |
| `logic.ts`, `view.ts`, `register.ts`, `common.ts` | Facility rows, views, facility classes and application-type register, shared helpers (`auditAs`, `demoNowIso`, `hash`) |
| `crms.ts`, `credit-files.ts`, `tracking.ts`, `operations-ui.tsx` | CRMS simulation and reporting status, credit-file checklist, waiver tracking, Operations status UI |
| `pages/facility-register-page.tsx`, `facility-page.tsx`, `waivers-page.tsx`, `logged-waivers.tsx`, `crms-desk-page.tsx`, `credit-files-page.tsx` | Screens |

## Routes
`/credit-admin` (facility register), `/credit-admin/facility`, `/credit-admin/waivers` (waivers and logged deferrals), `/credit-admin/crms`, `/credit-admin/credit-files`.

## Data model
Store keys: `cp` (CP state per facility key and condition), `released`, `waivers` (WaiverRequest: kind Waiver / Deferral / Sanction for breach, status e.g. Pending approval, Approved, Declined, Returned to requester, Withdrawn, Lapsed), `logged` (LoggedWaiver), `crmsSearches`, `crmsBatches`, `crmsResolved`, `files` (credit file item state).

## Rule keys
All `credit-admin.*` keys in REQUIREMENTS.md.

## Role access (roles.ts)
`credit-admin-officer`: `credit-admin: edit`, disbursement view, origination view (labelled "Loan workflow"), legal view; nav hides operations and `/origination/new`. `legal-officer`, System Admin and risk roles: view.

## Tests
`tracking.test.ts`: pending until approval reference or agreed at approval; expiring soon at the threshold and expired after the date; cleared and declined terminal; waived condition not counted as pending. Actions and operation handlers have no tests in this folder.

## Status
Prototype. Register, CPs, waivers, logging, CRMS desk and credit files built.

## Tech debt
TD-854 (simulated loss-event reference), TD-855 (`SIMULATED_LATENCY_MS = 1400` in `crms-desk-page.tsx`), TD-856 (call-report status demo state), TD-859 (fixed +01:00 date conversion in `waivers-page.tsx`), TD-951 (no facility for new applications). Also seen: `simulateCrms` generates results from a hash (demo).
