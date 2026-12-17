# Monitoring (Active Facility Management) — Implementation

## Design
`logic.ts` classifies days past due into the CBN ladder from rule thresholds and defines the exception types. `service.ts` runs raise / escalate / resolve / covenant test / APG / TOD actions, each with hooks, audit entries, events and notifications. `store.ts` is the persisted state. Approval outcomes (resolve, escalate, APG release) are applied by the Operations handlers in `platform.ts`. The covenant tracker's due window reads `monitoring.covenant.dueSoonDays` and is labelled "Past due ≤ N days".

## Files and entry points
| File | Role |
|---|---|
| `src/modules/monitoring/logic.ts` | CBN ladder, exception types, escalation |
| `src/modules/monitoring/service.ts` | Actions with hooks, audit, events, notifications |
| `src/modules/monitoring/store.ts` | Zustand store |
| `src/modules/monitoring/platform.ts` | Rules, operations, events, hooks, templates |
| `data.ts`, `audit.ts`, `hooks.ts`, `pending-approval.tsx`, `raise-exception.tsx` | Seed data, audit helper, hooks, UI helpers |
| `pages/covenants-page.tsx` etc. | Screens |

## Routes
`/monitoring`, `/monitoring/covenants`, `/monitoring/exceptions`, `/monitoring/escalation`, `/monitoring/guarantees`. Past-due screen exists as `pages/past-due-page.tsx`; its route is not under `src/app/(app)/monitoring` (not determined from code where it is mounted).

## Data model
`store.ts`: `exceptions: MonitoringException[]` (type, status Raised / Under review / Escalated / Resolved, level, `slaDueAt`, history, comments), `notes` by facility, `assignments`, `covenantTests` (Compliant / Breached / Waived), `apgActions`, `todActions`, `aiSignoffs`.

## Rule keys
See REQUIREMENTS.md; defined in `platform.ts`.

## Role access
`roles.ts`: `monitoring` edit for `loan-review-officer`, view for account officer, BDM, group head, directorate head, CCO-line roles, CRO, Head of Risk. Nav labels: loan review officer "Loan review"; account officer, BDM, group head, directorate head and similar roles "Active facility management"; module default `Active Facility Management` (`src/lib/nav.ts`).

## Tests
`labels.test.ts`: covenant page says "Past due ≤" and not "Test due"; `dueSoonDays` default is 10; module default label is Active Facility Management and the loan review officer keeps "Loan review"; CRO and Head of Risk hold neither connectors nor audit. No unit tests for `logic.ts` or `service.ts` in this module.

## Status
Review label and covenant window changes implemented (prototype).

## Tech debt
TD-602 (proposed approvers), TD-603 (seed constants), TD-604 (notification recipient lists). The covenant-window test asserts a source string, not behaviour.
