# Module documentation index

Per project invariant 14, each module has `REQUIREMENTS.md` and `IMPLEMENTATION.md` in `docs/modules/<module>/`. The modules below were created or changed by the prototype review of 15 December 2026 (tracker: `../REVIEW-2026-12-15.md`). Other modules (admin, ai, auth, enterprise-risk, executive, ifrs9, market-risk, master-data, operational-risk, operations, settings, connectors) do not have module documents yet.

Related documents: `../integration-points.md` (connector seams), `../../TECH-DEBT.md` (demo values), `../OPEN-QUESTIONS.md`, `../FRONTEND-CONVENTIONS.md`.

## Modules

| Module | Requirements | Implementation | Review package |
|---|---|---|---|
| committee | [REQUIREMENTS](committee/REQUIREMENTS.md) | [IMPLEMENTATION](committee/IMPLEMENTATION.md) | 6 |
| legal | [REQUIREMENTS](legal/REQUIREMENTS.md) | [IMPLEMENTATION](legal/IMPLEMENTATION.md) | 7 |
| middle-office | [REQUIREMENTS](middle-office/REQUIREMENTS.md) | [IMPLEMENTATION](middle-office/IMPLEMENTATION.md) | 7 |
| collateral | [REQUIREMENTS](collateral/REQUIREMENTS.md) | [IMPLEMENTATION](collateral/IMPLEMENTATION.md) | 7 |
| credit-admin | [REQUIREMENTS](credit-admin/REQUIREMENTS.md) | [IMPLEMENTATION](credit-admin/IMPLEMENTATION.md) | 5 |
| origination | [REQUIREMENTS](origination/REQUIREMENTS.md) | [IMPLEMENTATION](origination/IMPLEMENTATION.md) | 4, 9 |
| credit-analysis | [REQUIREMENTS](credit-analysis/REQUIREMENTS.md) | [IMPLEMENTATION](credit-analysis/IMPLEMENTATION.md) | 4 |
| portfolio | [REQUIREMENTS](portfolio/REQUIREMENTS.md) | [IMPLEMENTATION](portfolio/IMPLEMENTATION.md) | 8, 9 |
| workspace | [REQUIREMENTS](workspace/REQUIREMENTS.md) | [IMPLEMENTATION](workspace/IMPLEMENTATION.md) | 3 |
| monitoring | [REQUIREMENTS](monitoring/REQUIREMENTS.md) | [IMPLEMENTATION](monitoring/IMPLEMENTATION.md) | 3, 9 |
| disbursement | [REQUIREMENTS](disbursement/REQUIREMENTS.md) | [IMPLEMENTATION](disbursement/IMPLEMENTATION.md) | 9 |
| offer-letters | [REQUIREMENTS](offer-letters/REQUIREMENTS.md) | [IMPLEMENTATION](offer-letters/IMPLEMENTATION.md) | 9 |

## Review mapping (report ref to module to status)

Status: Done = built, merged to `proto/*`, deployed to the demo. Partial = built with the gaps listed in the next section.

| Package | Report refs | Module(s) | Status |
|---|---|---|---|
| 1 Data consistency | X1, E1 | Platform (`src/lib/data/seed.ts`) | Done |
| 2 Role menus | X2, AO-3, BDM-1, GH-1/2, DED-1, CCO-1/2, CRO-1/2/4/5, MCC-1, CA-1/2, CAD-2, LR-4, DM-1, IT-1, E2 | Platform (`src/lib/rbac/roles.ts`), middle-office (label "Application gates") | Done |
| 3 Dashboards | AO-1, LR-1, CAD-1, CCO-4, X8 | workspace, monitoring | Done |
| 4 CPM and scores | X4, X10, CA-4, E3 | origination, credit-analysis | Done; rating weights and bands are demo values |
| 5 Deferral and waiver | CAD-3, E5 | credit-admin | Partial; waiver logging not routed through Operations |
| 6 MCC / BCC secretariat | MCC-1..4, BCC-1, E6 | committee | Partial; no voting, quorum or Operations routing |
| 7 Collateral, middle office, legal | COL-1/2, MOO-1, LEG-1, E4 | collateral, middle-office, legal | Partial; coverage counts full value per facility; hard-copy check not a blocking gate |
| 8 Scoped MIS | BDM-2/3, GH-3, DED-2, E2 | portfolio | Done |
| 9 Labels and housekeeping | Section 6, X3/5/6/7/9, E7 | disbursement, offer-letters, monitoring, portfolio, origination | Partial; SLA / SOL wording sweep incomplete |

## Remaining known gaps

1. Committee voting and quorum, and Operations-workflow routing of committee decisions, are not built.
2. Reroute (origination, credit-admin) has logic and tests but no screen.
3. Legal hard-copy check is not a blocking disbursement gate.
4. Waiver logging is not routed through the Operations workflow.
5. SLA / SOL wording sweep is partial.
6. Credit-admin "My queue" and "My applications" tabs are not merged.
7. The collateral coverage page (`CoveragePage`) has no route under `src/app/(app)/collateral/`, and it counts the full collateral value against each facility it secures.
8. Rating weights and bands, and the 100% minimum cover, are demo values (see TECH-DEBT.md, TD-1001 to TD-1015).

## Conventions in these documents

- Rule keys are the keys registered in each module's `platform.ts` (or `rule-keys.ts`) and read with `getRule` at call time.
- Role access is the `modules` map of each role in `src/lib/rbac/roles.ts`: `view` or `edit` per module. The prototype checks module access; named permission keys from the backend catalogue do not exist in this app.
- Events and hook points are those declared in each module's `platform.ts`; they are in-browser in the prototype (`src/lib/platform/events.ts`, `hooks.ts`).
