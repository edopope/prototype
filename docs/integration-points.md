# Integration points

Every connector-like seam that exists in the prototype code. The prototype has no backend: each seam is simulated in the browser and marked `BACKEND SEAM` in code. Production integrations plug in through the Connectors framework (`src/modules/connectors`), never ad-hoc calls (project invariant 9).

## 1. Risk Data Spine connectors (PRD §5)

Catalogue: `src/modules/connectors/data.ts`. Health, schedule and runs are simulated (TD-601). Freshness SLA per connector is the rule `connectors.<id>.freshnessSlaMinutes`.

| Connector id | System | Direction | Trigger / schedule (from code) | Payload / method (from code) | Owning / consuming module |
|---|---|---|---|---|---|
| CON-CBA | Core banking (CBA), PRD §5.1 | Inbound; outbound for disbursement posting | Every 15 minutes + 01:00 batch | Near-real-time API, overnight batch file fallback; statement lines and balances. Disbursement authorisation posts to the CBA in production (TD-857) | connectors; consumers credit-admin, portfolio, monitoring, credit-analysis, disbursement |
| CON-BUR-A | Credit bureau A, §5.2 | Inbound (request/response) | On demand (origination, renewal) | API enquiry per obligor, mandatory pre-approval pull (CBN 3.7(c)) | connectors; origination |
| CON-BUR-B | Credit bureau B, §5.2 | Inbound (request/response) | On demand | API enquiry, second licensed bureau | connectors; origination |
| CON-CRMS | CBN CRMS, §5.2 | Outbound search and reporting; inbound returns | On demand | CRMS database search (CBN 3.7(d)); returns filed by Credit Admin. Simulated in `src/modules/credit-admin/crms.ts` (`simulateCrms`), TD-855 | credit-admin (CRMS desk) |
| CON-OBS | Other-bank statements, §5.3 | Inbound, manual upload | On upload | Customer-consented PDF statement with OCR parsing | origination |
| CON-OCR | Document upload, OCR and financial-statement ingestion, §5.4 | Inbound | Event-driven (queue) | Upload (PDF, Word, scanned image) to OCR to structured fields; every version retained. Origination `data.ts` generators stand in for it | origination, credit-analysis |
| CON-SECTOR | Sector and industry performance feed, §5.5 | Inbound, batch | Daily 06:00 | Scheduled feed mapped to tenant taxonomy and CBN classification | credit-analysis, portfolio |
| CON-MACRO | Macro-economic indicators, §5.5 | Inbound, batch | Daily 07:00 | Inflation, FX, GDP by sector, MPR, CRR, crude, PMI, yields | credit-analysis, market-risk |
| CON-CBN | CBN circulars and regulatory updates, §5.5 | Inbound, batch | Daily 08:00 | Regulatory update feed for the Rules and Parameters engine | admin (rules) |
| CON-LIMIT | Portfolio extraction and limit engine, §5.6 | Inbound | Every 30 minutes and on demand before approval | Full facility book from the CBA; single-obligor (CBN 3.2) and sectoral limit checks | portfolio, origination |
| CON-CSCS | SEC / CSCS securities registry, §5.7 | Inbound | Daily close (Phase 2), on upload (Phase 1) | Mark-to-market price, shareholding and lien confirmation, corporate actions. Price series simulated in `collateral/logic.ts` (TD-601) | collateral |
| CON-TRY | Treasury, FX and money-market, §5 | Inbound | Every 5 minutes (market hours) | Interface to the tenant treasury platform | market-risk |
| CON-HRIT | HR, security and IT systems, §5 | Inbound, batch | Daily 02:00 | Scheduled extracts for operational-risk KRIs | operational-risk |

## 2. Platform seams (cross-cutting)

| Seam | Direction | Trigger | Contract | Code | Backend replacement |
|---|---|---|---|---|---|
| Notification e-mail outbox | Outbound | Every `notify()` call | Branded HTML e-mail rendered per recipient into a bounded outbox (300 items) in `localStorage` (`credigit.ser.notifications`); viewable in Operations, Notifications. Nothing is sent | `src/lib/platform/notifications.ts` | Notification service (e-mail / SMS / in-app) |
| Domain event publisher | Outbound | Every `publish()` / `emit()` | Named events with subscribers and an event log; subscriber errors never break the caller. No webhook delivery in the prototype | `src/lib/platform/events.ts` | Backend event outbox, outbound webhooks and message publishers |
| Hook points | In-process, before/after, can veto or enrich | Before/after an operation | `defineHookPoints` / `registerHook` / `runHooks`; handler returns `{ veto }` or `{ ctx }` | `src/lib/platform/hooks.ts` | Server-side hook runner |
| Operations workflow | Internal | Operation submit/decide | Operation types and steps registered per module `platform.ts` | `src/lib/platform/operations.ts` | Workflow API |
| Rules and parameters | Inbound (config) | Read at call time (`getRule`) | Rule definitions registered per module | `src/lib/platform/rules.ts` | Rules and Parameters Engine API |
| Sign-in (Microsoft Entra ID) | Inbound identity | When `NEXT_PUBLIC_AZURE_AD_CLIENT_ID` is set | SPA registration, redirect to `/login/` | `src/lib/auth/accounts.ts` and its MSAL helper | Backend identity API |
| Master data | Inbound | Prototype build step `npm run sync:master-data` | Generated JSON plus overlay | `src/modules/master-data/store.ts` | `/api/v1/master-data` |
| NL query (AI console) | Internal | User query | Rules-based intent resolver over mock data; no external AI service (TD-905) | `src/modules/ai/intents.ts` | NL-to-structured-query service |

## 3. Module-level seams

| Module | Seam | Direction | Trigger | Contract | Code |
|---|---|---|---|---|---|
| committee | Mock OCR reader for uploaded minutes | Inbound (document) | Secretariat uploads minutes | Text in; condition lines out, selected by the cue words in rule `committee.conditionCues`; secretariat confirms or rejects each proposal. No real OCR: the minutes arrive as pasted text | `src/modules/committee/actions.ts` (`readConditions`, `uploadMinutes`) |
| committee | Circulation e-mail and member response link | Outbound e-mail, inbound token response | Secretariat sends circulation | Per-member token; response page `/committee-response/?token=`. Tokens are issued client-side in the prototype | `committee/actions.ts`, `committee/pages/response-page.tsx` |
| credit-admin | CRMS facility reporting batches | Outbound | Credit Admin submits a batch | `CrmsBatch` records in the store; submission is simulated | `credit-admin/crms.ts`, `store.ts` |
| credit-admin | Loss-event creation on sanction for breach | Outbound to Operational risk | Sanction | Reference is simulated (TD-854) | `credit-admin/platform.ts` |
| disbursement | CBA posting on authorisation, step-up OTP | Outbound to CBA; inbound step-up proof | Checker authorises | Posting reference simulated (TD-857); OTP accepts any 6 digits (TD-858) | `disbursement/platform.ts`, `pages/disbursement-page.tsx` |
| collateral | NGX / CSCS price feed, valuation, lien and legal-search records | Inbound | Revaluation | Generated series (TD-601, TD-603) | `collateral/logic.ts`, `collateral/data.ts` |
| origination | OCR, statement, bureau and CBA data generators | Inbound | Application creation | Deterministic demo generators | `origination/data.ts` |
| portfolio | Month-end snapshots and report-generation jobs | Inbound / batch | Period end | Seeded snapshots; report jobs run in the browser | `portfolio/data.ts`, `portfolio/store.ts` |
| offer-letters | Letter issue to customer | Outbound | Legal sign-off | Document rendered in browser; no delivery channel. Not determined from code whether any e-mail is sent | `offer-letters/actions.ts` |

Contract details for the new modules are in `docs/modules/<module>/REQUIREMENTS.md` (integration points section).
