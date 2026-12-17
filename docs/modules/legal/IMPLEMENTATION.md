# Legal — implementation

## Design
Pure selectors in `logic.ts` (unit-tested) over documents and collateral in the shared db; commands in `service.ts` with guard, hook, audit, event, notify. Only the hard-copy checks live in the module store.

## Files and entry points
| File | Purpose |
|---|---|
| `src/modules/legal/logic.ts` | `documentsToReview`, `collateralDocumentsToVerify`, `executedAwaitingHardCopy`, `expiredValuations`, `searchQueue`, `canActLegal`, `gateBlocked` |
| `src/modules/legal/service.ts` | `reviewDocument`, `confirmHardCopy` |
| `src/modules/legal/store.ts` | `credigit.ser.legal` (version 1) |
| `src/modules/legal/platform.ts` | Rules, template, events, hooks |
| `src/modules/legal/pages/legal-queue-page.tsx` | One page component, switched by `queue` prop |

## Routes
`/legal` (security review), `/legal/documents`, `/legal/collateral-documents`, `/legal/search`, `/legal/valuations`, `/legal/waivers` (info alert pointing to the deferrals and waivers log). Nav in `src/lib/nav.ts`.

## Data model
`{ hardCopy: Record<docId, { by, at }> }` plus `setHardCopy`, `reset`. Document status changes are written to the shared db (`documents`).

## Rule keys
`legal.executedDocumentKinds`, `legal.minReasonLength`.

## Role access (roles.ts)
`legal-officer`: `legal: edit`, collateral edit, offer-letters edit, credit-admin view; nav hides operations and collateral. `credit-admin-officer`: `legal: view`. Other roles: not determined beyond roles.ts.

## Tests
`logic.test.ts`: review queue excludes verified, rejected and collateral documents; collateral queue; hard-copy queue; expired valuations oldest first; search queue; gate blocked until every executed document is checked; only the legal officer holds `legal: edit`. `service.ts` has no tests.

## Status
Prototype. Queues and review work; gate not wired.

## Tech debt
No TD ids. Literals seen: default executed kinds and minimum reason length are demo rule values; hard-copy timestamp uses real `Date` rather than the demo clock.
