# Offer Letters — Implementation

## Design
Letters are seeded deterministically from applications at stage Offer to Booked; the store keeps only records created or changed (by id) merged over the derived seed. `merge.ts` merges obligor, facility, collateral and selected clauses into the tenant's currently approved house template at generation time. Letter lifecycle: Draft, Legal review, Issued, Accepted (display status adds Expired). Clause and template changes are Operations requests approved by Legal; every letter edit appends a version-history entry, an audit event and a domain event.

## Files and entry points
| File | Role |
|---|---|
| `src/modules/offer-letters/store.ts` | Persisted letters, clauses, templates (`credigit.ser.offer-letters`) |
| `merge.ts` | Merge context, approved rate, repayment wording |
| `actions.ts` | `editLetter`, `commentOnLetter`, `submitForSignoff`, `recordAcceptance`, `submitClauseChange`, `saveTemplateDraft`, `submitTemplate` |
| `library.ts`, `template.ts` | Clause library and house-template seeds and types, merge field list |
| `platform.ts` | Rules, operations, events, hooks, templates |
| `letter-document.tsx`, `pages/*` | Letter rendering and screens |

## Routes
`/offer-letters`, `/offer-letters/letter`, `/offer-letters/library`, `/offer-letters/template`.

## Data model
`OfferLetter`: id, applicationId, ref, templateId, `templateVersion`, clauseIds, `clauseEdits`, `customClauses`, `validityDays`, status, `versions` (`LetterVersion`), `comments`. `Clause` with history entries (`ClauseVersion`); `HouseTemplate` (status Approved, Draft, Pending Legal sign-off, Retired; `productLine`).

## Rule keys
See REQUIREMENTS.md; defined in `platform.ts`.

## Role access
`roles.ts`: `offer-letters` edit for `legal-officer`; view for account officer, BDM and similar front-office roles; absent for CRO and Head of Risk (risk oversight set excludes it).

## Tests
No `*.test.ts` file in `src/modules/offer-letters`. The version-hiding change is not covered by a test.

## Status
Version columns and labels removed from clause library and template tables (prototype); other version displays remain (see Known gaps).

## Tech debt
TD-851 (demo approved rate), TD-852 (repayment wording map), TD-853 (`CP-02` clause id), TD-859 (cited for the offer-letter page; see TECH-DEBT.md). Template version numbers still drive internal ids (`<id>-<version>`).
