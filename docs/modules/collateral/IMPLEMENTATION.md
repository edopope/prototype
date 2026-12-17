# Collateral — implementation

## Design
Register fields (value, perfection) live in the shared db; the module store holds verifications, legal records, valuations history, liens, simulated prices, margin calls, reminders and insurance. `logic.ts` and `cover.ts` are pure. Commands in `service.ts` are permission-guarded, hooked, audited, evented and notified; approvals run through Operations types registered in `platform.ts` (handlers load `service.ts` lazily).

## Files and entry points
| File | Purpose |
|---|---|
| `src/modules/collateral/platform.ts` | Rules (incl. generated haircut rules), 4 operation types, templates, events, hooks |
| `src/modules/collateral/service.ts` | `registerCollateral`, `recordValuation`, `requestVerification` / `applyVerification` / `verificationQueried`, `advancePerfection` / `applyPerfectionComplete`, `reportDefect`, `cureDefect`, `recordSearch`, `confirmGenuineness`, `vaultDocuments`, `checkOutDocuments`, `returnDocuments`, `requestLegalSignoff` / `applyLegalSignoff`, `recordInsuranceRenewal`, `uploadDocuments`, `sendReminders`, `setSimulatedPrices`, `raiseMarginCall`, `requestMarginRelease` / `applyMarginRelease` |
| `src/modules/collateral/logic.ts` | Adjusted value, exposure, pledged units, reference prices, alerts |
| `src/modules/collateral/cover.ts` | `insuranceStatus`, `daysTo`, `revaluationDue`, `revaluationOverdue`, `coverage` |
| `src/modules/collateral/data.ts`, `store.ts` | Seeds and persisted state (`credigit.ser.collateral`) |
| `pages/register-page.tsx`, `item-page.tsx`, `verification-page.tsx`, `legal-page.tsx`, `insurance-page.tsx`, `coverage-page.tsx`, `shares-page.tsx` | Screens |

## Routes
`/collateral` (register), `/collateral/item?id=` (record), `/collateral/verification`, `/collateral/legal`, `/collateral/insurance`, `/collateral/shares`. Nav also lists `/collateral/coverage`; no matching route file found under `src/app/(app)/collateral/`.

## Data model
`verifications`, `legal` (partial legal record per item), `valuations` (history per item), `liens`, `prices` + `pricesAt`, `marginCalls` (at, by, exceptionId, topUp, release fields), `reminders` (dedupe by alert id), `insurance` (expiry, by, at). Typed in `store.ts`.

## Rule keys
See REQUIREMENTS.md: `collateral.haircut.*`, `collateral.perfection.stallDays`, `collateral.revaluation.*`, `collateral.insurance.warningDays`, `collateral.margin.minCoverPct`, `collateral.coverage.minCoverPct`, `collateral.valuation.bases`, `collateral.legal.minOpinionLength`, `collateral.documents.*`.

## Role access (roles.ts)
`collateral-officer`: edit, nav hides `/middle-office/*` and `/collateral/legal`, `/collateral/verification`. `middle-office-officer` and `legal-officer`: edit, collateral nav entry hidden (they use their own module menus). Credit-risk roles: view, hide `/collateral/legal` for CRO / Head of Risk groups, label "Collateral".

## Tests
`cover.test.ts`: insurance status (valid / expiring / expired / none), revaluation due and overdue, coverage (perfected only, shortfall, covered at minimum, unsecured). `service.ts` and `logic.ts` have no dedicated tests.

## Status
Prototype. Register, verification, legal, insurance and share margin flows built; coverage route not wired.

## Tech debt
TD-111 (haircuts duplicated in origination), TD-601 (price simulator inputs in `logic.ts`, `shares-page.tsx`), TD-602 (operation approver roles are proposals), TD-603 (seed generators), TD-604 (notification `toRoles` literals). Also seen: tenant haircut table in `platform.ts` (`tenantHaircuts`) is a code list of demo values.
