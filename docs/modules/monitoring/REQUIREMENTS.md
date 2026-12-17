# Monitoring (Active Facility Management) — Requirements

## PRD references and review refs
- PRD §6.4 (monitoring): §6.4.1 days-past-due ladder, §6.4.2 APG / TOD, §6.4.3 inflow envelope, §6.4.4 exceptions and escalation; §6.7.1 IFRS 9 stage mapping.
- Review 15 Dec 2026: covenant "Past due" wording and window; "Active Facility Management" label.
- Open questions: MON1-MON6 in `docs/OPEN-QUESTIONS.md` (two MON1-MON4 series exist; the later one covers sign-offs and APG release).

## Scope
Facility monitoring: covenant tracker, exceptions, escalation ladder, guarantees (APG) and TOD handling, facility notes and assignments, AI-flag sign-off. This change relabels the module and rewords the covenant tracker.

## User stories
- As a loan review officer I track covenants and see which are past due or due within a configurable window.
- As a loan review officer I raise exceptions, escalate them and request their resolution with evidence.
- As Head of Risk or CCO I sign off exception resolution and manual escalation.
- As a user in a front-office or oversight role I find the module under "Active Facility Management"; the loan review officer sees "Loan review".

## Business rules (rule keys)
| Key | Note |
|---|---|
| `monitoring.covenant.dueSoonDays` | Covenant "Past due ≤" window; default 10 (asserted by `labels.test.ts`) |
| `monitoring.dpd.{watchlist,substandard,doubtful,lost}FromDays`, `monitoring.cbn.*ProvisionPct` | CBN ladder and provisions |
| `monitoring.escalation.boardRoles`, `.boardMaterialityNgn` | Level 4 notification |
| `monitoring.exceptions.evidenceRequiredTypes`, `.minEvidenceLength`, `.minDetailLength`, `.minReasonLength` | Evidence rules |
| `monitoring.inflow.envelopeBandPct`, `.offSeasonIndexBelow`, `monitoring.nature.default` | Inflow envelope |
| `monitoring.periodic.nextDueDays`, `monitoring.apg.expiryWarningDays`, `monitoring.tod.regularisationDays`, `monitoring.tod.nonPerformingDays`, `monitoring.assignment.roles` | Other windows |
Defaults: see `src/modules/monitoring/platform.ts`.

## Permissions and role access
Module key `monitoring`: edit for Loan Review Officer; view for account officer, BDM, group head, directorate head, CCO-line, CRO, Head of Risk. Named permission keys: not determined from code.

## Operations workflows
| Operation type | Step (SLA) |
|---|---|
| `monitoring.exception.resolve` | Head of Risk / CCO (24 h) |
| `monitoring.exception.escalate` | Head of Risk / CCO (8 h) |
| `monitoring.apg.release` | CCO / Credit Admin Officer (24 h) |

## Notifications (templates)
`monitoring.exception-raised`, `monitoring.exception-escalated`, `monitoring.exception-resolved`, `monitoring.covenant-breached`.

## Events and hook points
Events: `monitoring.exception.{raised,escalated,status-changed,resolution-requested,resolved,commented}`, `monitoring.escalation.swept`, `monitoring.covenant.{tested,breached}`, `monitoring.apg.{status-changed,released}`, `monitoring.tod.status-changed`, `monitoring.facility.{assigned,noted}`, `monitoring.ai-flag.signed-off`.
Hooks: `exception.{raise,escalate,resolve}.{before,after}`, `covenant.test.{before,after}`.

## Integration points
CBA (days past due, balances) and the SLA scheduler are simulated; "Run escalation sweep" stands in for a scheduler. See `docs/integration-points.md`.

## Open questions
MON1-MON6 (SLA per level, evidence-free closure, inflow envelope width, Nature-of-Business field, TOD / APG windows, CBN ladder). TD-602 records the proposed approver roles.

## Known gaps
- Past-due window of 10 days is a default rule, not a PRD value.
- Not determined from code whether every screen uses "Active Facility Management" (seed.ts and nav.ts do).
- Notification recipient roles are code lists (TD-604).
