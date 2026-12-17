# Workspace (dashboards and inbox) — Requirements

## PRD references and review refs
- PRD references: not determined from code (the module comments cite none). Role dashboards follow PRD §4.1 role duties.
- Review 15 Dec 2026, Section 4: AO-1, BDM-1, CAD-1, LR-1, CCO-3, CCO-4, X8, CA-5 (dashboard figures and definitions).

## Scope
Role dashboard (`/dashboard`) and the inbox / My tasks (`/inbox`). The workspace has no approvals of its own: approvals awaiting the user come from Operations. This change makes dashboard figures reconcile and adds one-line definitions of every pipeline stage.

## User stories
- As any user I see one "Open applications" tile whose stage counts add up to it, and one SLA tile split into "with me" and "pending upstream".
- As any user I see open Operations requests as one figure (Pending and In progress are the same).
- As a loan review officer I see monitoring flash points that reconcile and link to a list.
- As a user I read what each stage means, and what SLA and SOL stand for, from help text.
- As a user I complete or reopen tasks and sign off or dismiss AI-flagged exceptions.

## Business rules (rule keys)
| Key | Purpose |
|---|---|
| `workspace.nearLimitPct` | Sector near-limit warning |
| `workspace.slaDueSoonDays`, `workspace.taskDueSoonDays` | Due-soon windows |
| `workspace.highPriorityAmountNgn` | High-priority approval amount |
| `workspace.stalledStageDays`, `workspace.inflowShortfallRatio` | AI flag thresholds |
| `workspace.nplAlertPct` | NPL tile turns red above this |
| `workspace.decisionsWindowDays`, `workspace.activityWindowHours` | Look-back windows |
| `workspace.ownedStages.account-officer` / `.bdm` / `.credit-admin-officer` | Stages that count as "with me" |
| `workspace.noRequestRoles` | Roles with no "My requests" |
Default values: not listed here; see `src/modules/workspace/platform.ts`.

## Permissions and role access
Every role holds `dashboard` view and `inbox` edit (the shared `common` module set in `roles.ts`). Named permission keys: not determined from code.

## Operations workflows
None registered by this module.

## Notifications (templates)
None registered by this module.

## Events and hook points
Events: `workspace.task.completed`, `workspace.task.reopened`, `workspace.ai-flag.signed-off`, `workspace.ai-flag.dismissed`.
Hooks: `workspace.task.update.{before,after}`, `workspace.ai-flag.review.{before,after}`.

## Integration points
None. Figures read the shared spine (applications, facilities, obligors, Operations requests, monitoring store). See `docs/integration-points.md`.

## Open questions
None specific to this module in `docs/OPEN-QUESTIONS.md` that were found while reading code. Not determined from code whether CCO-4 and CA-5 definitions were confirmed with Credigit.

## Known gaps
- SLA / SOL wording sweep is partial: the help texts exist (`SLA_HELP`, `SOL_HELP`) but not every screen spells the abbreviations out.
- Stage definitions and help strings are copy in code (`figures.ts`), not tenant-configurable.
- Time reference is the demo clock (`DEMO_NOW`).
