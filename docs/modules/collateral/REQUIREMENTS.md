# Collateral — requirements

## PRD references / review refs
PRD §4.1, §6.5 (perfection, legal), §6.7.3 (haircuts), CBN 12.13(a)(1) (perfected collateral only). Review of 15 Dec 2026: COL-1, COL-3, LR-3 (outstanding collateral), CMO / MOO gates. Open question COL3 in `docs/OPEN-QUESTIONS.md`.

## Scope
Collateral register and record (valuation, perfection, legal record, documents, lien), Middle Office verification queue, legal review view, insurance tracking, coverage report per facility, share-backed collateral (SEC / CSCS, Phase 2) with margin calls, reminders and alerts.

## User stories
- As Collateral Management Officer I register collateral, record valuations, advance perfection, vault and check out documents, record insurance renewal and upload documents.
- As Middle Office officer I verify or query a recorded valuation.
- As Legal Officer I record searches, confirm genuineness and give a legal sufficiency opinion.
- As Credit Admin I accept legal sign-off; as risk staff I raise and release margin calls on share collateral.
- I see coverage of each live facility against the minimum cover.

## Business rules
Haircut rules `collateral.haircut.<type slug>` (PRD §6.7.3 values: cash 0, quoted shares 20, residential and commercial mortgage 50; other types are tenant demo values: equitable mortgage 50, debenture 50, vehicle 40, equipment 45, domiciliation 60, personal guarantee 100, corporate guarantee 70, insurance policy 50).
| Rule key | Default |
|---|---|
| `collateral.haircut.residentialKeywords` | duplex etc. (mortgage classifier) |
| `collateral.perfection.stallDays` | 90 |
| `collateral.revaluation.warningDays` | 90 |
| `collateral.revaluation.cycleMonths` | 36 |
| `collateral.insurance.warningDays` | 30 |
| `collateral.margin.minCoverPct` | 100 |
| `collateral.coverage.minCoverPct` | 100 |
| `collateral.valuation.bases` | list of valuation bases |
| `collateral.legal.minOpinionLength` | 5 |
| `collateral.documents.maxSizeMb` / `.accept` | 20 / .pdf,.jpg,.png,.docx |

## Permissions and role access
Module `collateral`: `collateral-officer` edit, `middle-office-officer` edit, `legal-officer` edit; credit-risk and executive roles view. Named permission keys: Not determined from code.

## Operations workflows (registered in platform.ts)
| Type | Step (approver roles, SLA) |
|---|---|
| `collateral.valuation.verify` | Middle Office verification (middle-office-officer, 48h); reject queries the valuation |
| `collateral.legal.signoff` | Credit Administration acceptance (credit-admin-officer, cco, 48h) |
| `collateral.perfection.complete` | Legal confirmation (legal-officer, 48h) |
| `collateral.margin.release` | Cover verification (middle-office-officer, head-of-risk, 24h) |

## Notifications
Templates: `collateral.margin-call`, `collateral.margin-call-released`, `collateral.insurance-expiring`, `collateral.revaluation-due`, `collateral.perfection-defect`, `collateral.valuation-queried`.

## Events and hook points
Events (19): `collateral.collateral.registered`, `collateral.valuation.recorded|verified|queried`, `collateral.perfection.advanced|completed|defect-reported|defect-cured`, `collateral.legal.search-recorded|genuineness-confirmed|vaulted|checked-out|signed-off`, `collateral.insurance.renewed`, `collateral.document.uploaded`, `collateral.margin-call.raised|released`, `collateral.prices.refreshed`, `collateral.reminder.sent`.
Hooks: `collateral.valuation.record.before|after`, `collateral.perfection.advance.before|after`, `collateral.legal.signoff.before|after`, `collateral.margin-call.raise.before|after`.

## Integration points
Market price feed for quoted shares and SEC / CSCS (simulated; TD-601), valuer reports, document vault: Not determined from code beyond the simulator.

## Open questions
COL3 (minimum coverage and product variation), plus LR-3 "outstanding collateral" (see OPEN-QUESTIONS.md).

## Known gaps
- Coverage page counts the full collateral value against each facility; items securing several facilities are not apportioned.
- 100% minimum cover and tenant haircuts are demo values.
- `CoveragePage` exists and nav links `/collateral/coverage`, but no route file under `src/app/(app)/collateral/` renders it. Not determined whether it is intended elsewhere.
- Hard-copy and legal checks are not blocking disbursement (see Legal).
