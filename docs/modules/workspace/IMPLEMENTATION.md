# Workspace (dashboards and inbox) — Implementation

## Design
`figures.ts` holds pure functions so dashboard figures can be tested without React or stores. Applications are grouped into `open` (Draft, Documents, Analysis, Recommendation, Approval), `post-approval` (Offer, Conditions, Disbursement) and `closed` (Booked, Declined, Withdrawn); open + post-approval + closed equals all applications in scope. `applicationFigures` computes totals, stage counts, SLA breaches (split into "with me" using the role's owned stages and "pending upstream") and due-soon counts. `applicationTiles` and `monitoringTiles` build tiles that each link to a list. `openRequestCount` merges Pending and In progress Operations requests.

## Files and entry points
| File | Role |
|---|---|
| `src/modules/workspace/figures.ts` | Stage groups, definitions, help strings, figure and tile builders |
| `src/modules/workspace/data.ts` | Hooks (`useApprovalsAwaiting`, `useRoleTasks`, `usePortfolioSnapshot`, `useMonitoringFlashPoints`), `useWorkspaceStore` |
| `dashboard-page.tsx`, `inbox-page.tsx` | Screens |
| `platform.ts` | Rules, events, hook points |
| `use-audit-log.ts` | Audit helper |

## Routes
`/dashboard` (`src/app/(app)/dashboard/page.tsx`), `/inbox` (`src/app/(app)/inbox/page.tsx`).

## Data model
`useWorkspaceStore` (zustand, persisted): task completion state and AI-flag sign-offs. Figures are derived from the shared database and other module stores.

## Rule keys
See REQUIREMENTS.md; all are defined in `platform.ts` under module `workspace`.

## Role access
`roles.ts` `common`: `dashboard: view`, `inbox: edit` for every role. No per-role hide of these routes was found. Dashboard content varies by role through `DashboardKind`, owned-stage rules and `workspace.noRequestRoles`.

## Tests
`figures.test.ts`: stage groups agree with origination open stages and every stage is defined; for every role, open + post-approval + closed equals all, stage counts add up and SLA layers add up; application tiles have one Open applications tile, one SLA tile, no duplicates and every tile links to a list; Pending and In progress requests are one figure; loan review flash points reconcile and link to a list.

## Status
Review figures and definitions implemented (prototype).

## Tech debt
No TD rows cite workspace. Literals seen: stage definition and help text copy in `figures.ts`; `DAY_MS` constant; demo clock `DEMO_NOW` in `data.ts`.
