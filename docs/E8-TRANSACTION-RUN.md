# E8 — complete transaction run (walkthrough script)

Sign-off criterion E8: one complete transaction for a contingent instrument and one funded facility, from application to disbursement and monitoring.
The automated proof is `src/lib/e2e-transaction.test.ts` (run `npx vitest run src/lib/e2e-transaction.test.ts`). This script repeats the same steps by hand on the live demo.
Switch role with the demo role switcher (top bar). Use a fresh browser profile or Settings, then Reset demo data, so earlier edits do not interfere.

Two transactions:

| | A. Advance Payment Guarantee (contingent) | B. Term loan (funded) |
|---|---|---|
| Amount | ₦50,000,000 | ₦6,000,000,000 |
| Tenor | 12 months | 36 months |
| Collateral | none | legal mortgage (₦9.6bn market value) |
| Approval route (chart-flow) | BDM, then Credit Analyst + Group Head | BDM, Credit Analyst + Group Head, CCO + Directorate Head, CRO + MD, then MCC |
| Ends at | **Released** | **Disbursed** |

Pick an existing, non-watchlist corporate obligor for each (the test picks ones the recommendation engine approves and the limit gate passes). In every step the screen should also show the audit entry (Audit trail) and the domain event (Operations, Events and hooks). A wrong role either does not see the button or is refused with a message.

## Steps (both transactions unless marked)

| # | Sign in as | Page | Action | Expected result |
|---|---|---|---|---|
| 1 | Account Officer | Origination, New request | Choose obligor, product, amount, tenor, purpose. For B add the mortgage under Collateral. Save draft. | Application appears in My queue at stage **Draft**. Audit "Saved application draft"; event `origination.application.created`. |
| 2 | Account Officer | Application, Documents | Upload Audited financials, Bank statement, KYC. Submit application. | Documents show "Processing OCR" then Extracted; stage **Documents** (becomes Analysis once OCR is done). Event `origination.document.uploaded`, `origination.application.submitted`. |
| 3 | Credit Analyst | Application, Documents | Verify the extracted documents. Click Send to analysis. | Documents **Verified**; stage **Analysis**. A role without edit access (for example Disbursement Maker) does not see the actions. |
| 4 | Credit Analyst | Credit Analysis, 360 RAR; Application, Financials and Recommendation | Refresh the 360 RAR assessment. Run bureau and CRMS checks. Run the portfolio-limit gate. | Audit "Refreshed 360 RAR assessment", "Pulled credit bureau reports"; limit gate **Within limit**; bureau and CRMS gates **met**. |
| 5 | Credit Analyst | Application, Recommendation | Adopt the system recommendation. Add one condition from the library. | Recommendation shown; condition count +1; adding the same condition again is refused ("already on the request"). Event `origination.covenant.added`. |
| 6 | Credit Analyst | Application, Memo (CPM) | Open the credit proposal memo (assembles all sections), sign it off, e-mail the secretariat. | Memo status "Signed off"; audit "Signed off AI-drafted credit memo"; event `origination.cpm.emailed`. |
| 7 | Credit Analyst, then Account Officer | Application, Next step | Credit Analyst clicks Complete analysis; the Account Officer who created it clicks Submit for approval. | Stage **Recommendation**; a Pending credit-approval request appears in Operations, Approvals with the chart-flow steps above. |
| 7b | Legal Officer (B only) | Legal, Collateral; Collateral item | Record the search result Clean, advance perfection to Documentation. | Gate "Collateral due diligence" is met. Until then the BDM cannot concur ("Collateral due diligence is not complete"). |
| 8 | Account Officer (refusal check), then BDM, Credit Analyst, Group Head, CCO, Directorate Head, CRO, MD (per route) | Operations, Approvals | The requester tries to approve (refused: segregation of duties). Each approver in route order approves; a wrong-role user is refused ("waiting for a different role"). | After the BDM the stage becomes **Approval**; after the last tier the request is **Approved** and the application chain shows all tiers signed. Event `operations.request.approved`, `origination.application.approved`. |
| 9 | MCC Secretariat, then MCC (B only) | Committee | Secretariat schedules the MCC meeting, sequences the agenda with the application, sends the notice, uploads the minutes and confirms the condition proposed. The MCC member approves the Tier 5 step in Approvals. | Meeting with the application on the agenda; minutes stored; confirmed condition on the register. Roles without Committee edit access cannot schedule. |
| 10 | Account Officer, Legal Officer | Origination, then Offer letters | Account Officer releases to offer letter (stage **Offer**), opens the letter, sends it to Legal. Legal Officer signs off and issues (Approvals). Account Officer records the customer's acceptance. | Letter status Draft, Legal review, **Issued**, **Accepted**. Stage **Conditions**. A **facility** (status Pending disbursement) now exists for the application (fix made for E8). |
| 11 | Credit Administration Officer | Credit administration, Facility, conditions precedent | Log a **deferral** against one condition with an approval reference and an expiry date. Confirm every other condition met. Clear the deferral. | Deferral in force: condition shows **deferred** (an Account Officer is refused: "Your role cannot log deferrals"). After clearing it shows **met**; all conditions met. Event `credit-admin.waiver.logged`, `credit-admin.waiver.cleared`. |
| 12 | Legal Officer, Collateral Officer, Middle Office Officer | Middle office, Application gates; Collateral | (B) Collateral Officer advances perfection to Registration and requests valuation verification and perfection completion; Legal Officer confirms perfection; Middle Office Officer verifies the valuation. (Both) Middle Office Officer verifies exposure and limit utilisation. Legal verifies a document. | Application gates screen: **CMO Cleared** (APG: Not required) and **MOO Cleared**, no outstanding reasons. Account Officer is refused on exposure verification. |
| 13 | Credit Administration Officer, then Head of Risk | Credit administration, Facility; Approvals | Request release for disbursement. Head of Risk confirms it (the requester cannot). | Release confirmed. Stage **Disbursement**. Event `credit-admin.facility.released`. |
| 14 | Disbursement Maker, then Disbursement Checker | Disbursement | Maker prepares the drawdown (account and amount). A different Checker authorises (step-up code above the threshold). | Maker cannot authorise their own request; the Account Officer who initiated cannot be Maker; wrong roles refused. Authorised with a **CBA posting reference** (`CBA/DSB/…`, simulated). Audit "Authorised disbursement"; event `disbursement.request.authorised`. |
| 15 | Any viewer with Disbursement access | Disbursement, Queue and Register | Find the facility. | APG shows **Released**, term loan shows **Disbursed**; facility status **Active**, outstanding equals the amount, application stage **Booked**. |
| 16 | Loan Review Officer or Portfolio MIS | Active Facility Management: Covenants, Guarantees (APG), Past due and exposure | Look up the facility. | Covenants tracker lists it (tiles read "Past due ≤ N days"); APG appears on the Guarantees page; the facility is in the active book for the Past due ladder (current, 0 days) with its exposure (APG: the guarantee amount). |

## What the automated test asserts at every step

- **Permission or guard:** a wrong role, the requester, or an unauthorised role is refused (operation engine role check, segregation of duties, module access, `logWaiver`, legal, middle office and disbursement maker/checker guards).
- **Audit:** a new audit entry with the action text above.
- **Event:** the named domain event is published.
- **Screen state:** the application stage, letter status, CP status, gate status, queue stage and facility status the pages would show.

## Fixes made while building the test

1. **No facility existed for a new application.** Credit Administration and Disbursement work on facilities, but only seeded applications had one, so a newly originated deal could never be released or disbursed. Fix: recording the customer's acceptance now creates the facility (Pending disbursement) in `src/modules/offer-letters/actions.ts` (rate from the new rule `offer-letters.defaultRatePct`, event `offer-letters.facility.created`).
2. **Release did not move the application on.** Confirming release left the application at Conditions. Fix: the release operation now moves it to Disbursement (`src/modules/credit-admin/platform.ts`).

## Known simplifications (not blocking E8)

- The CBA posting reference is generated on the Checker's authorisation (simulated connector, TD-857); there is no separate "Awaiting CBA posting" wait in the demo.
- OCR is simulated; the test sets documents to Extracted the way the wizard's progress bar does.
