# Loan origination — requirements

## PRD references / review refs
PRD §5.4 (documents), §5.6 and §6.1.5 (limit gate, recommendation engine, override), §6.1.1–6.1.3 (chart-flows, Fast-Track), §6.12 (credit proposal memo). Review items X4 / CA-4 / E3 (CPM), PA-1 (reroute), AO-1, AO-2. Open questions CPM1, PA-1, DASH-T5-4 in `docs/OPEN-QUESTIONS.md`.

## Scope
Pipeline of credit requests (all, my queue, my applications), new application, application record with tabs (overview, financials and COP, 360 RAR, documents, collateral, credit memo, recommendation, approvals, comments, activity), portfolio limit gate, recommendation engine with override, approval chart-flows, credit proposal memo (screen, print route, e-mail), release to offer letter, withdrawal, reroute action.

## User stories
- As Account Officer I create, document and submit a request; it goes to analysis, recommendation and approval.
- As Credit Analyst I run the limit gate and bureau / CRMS, adopt or override the engine recommendation.
- As an approver I decide through the credit approval operation; breaches need a CRO / Board exception.
- I e-mail the credit proposal memo to the committee secretariat.
- A platform administrator may reroute an application to another initiating officer (action only).

## Business rules
Origination holds 80+ rules (`origination.*`), grouped:
- Limits: `singleObligorPct` (20), `largeExposurePct`, `offBalanceWeightPct`, `offBalanceProducts`, `limitGate.warnUtilisationPct`, `coverage.warnPct`.
- COP: `cop.highBand` (0.85), `cop.mediumBand` (0.6), `cop.gaugeMax` (1.2), `cop.explanationMinLength`.
- Engine: `engine.declineGradeAtOrAbove` (8), `engine.conditionsGradeAtOrAbove`, `engine.minCoverPct` (100), `override.minReasonLength`.
- SLA: `sla.standardDays` (10), `sla.fastTrackDays` (3), `sla.dueSoonDays`, `sla.warnWithinHours`, `sla.limitExceptionHours`, `sla.overrideHours`.
- Products and documents: `products`, `fastTrack.variants`, `defaultTenorMonths` (12), `docs.required`, `docs.requiredNonRetail`, `docs.acceptedTypes`, `docs.maxUploadMb`, `ocr.reviewBelowPct`.
- Roles: `roles.initiators|analysts|recommenders|releasers|uploaders`, `cpm.recipients`.
- Collateral at pledge: `haircut.<type>`, `collateral.forcedSalePct`, `collateral.revaluationDays`.
- Reroute: `rerouteRoles` (it-support), `rerouteStages`, `rerouteMinReason`.

## Permissions and role access
Module `origination`: edit for front office, analysts, committee members and others; view for credit admin, risk and oversight roles. Action eligibility is rule-driven (`origination.roles.*`) rather than named permission keys: Not determined from code for named catalogue keys.

## Operations workflows (platform.ts)
`credit.facility-approval.t1` to `.t7` (one type per route length, TD-113) and `.fast-track`; `origination.limit-exception` (CRO / Board); `origination.recommendation-override` (CCO / CRO review).

## Notifications
`origination.application-submitted`, `ready-for-analysis`, `analysis-complete`, `credit-approved`, `credit-declined`, `returned-for-rework`, `limit-breach`, `limit-exception-decided`, `recommendation-overridden`, `document-uploaded`, `documents-verified`, `released-to-offer`, `comment-mention`, `cpm-emailed`, `application-withdrawn`, `application-rerouted` (in `reroute.ts`).

## Events and hook points
Events include `origination.application.created|submitted|sent-to-analysis|analysis-completed|approved|declined|returned|released-to-offer|withdrawn|rerouted`, `origination.approval.submitted|withdrawn`, `limit-gate.checked|breached`, `limit-exception.requested|granted|refused`, `recommendation.adopted|override-requested|overridden`, `covenants.tagged`, `bureau.pulled`, `cop.explained`, `memo.signed-off`, `covenant.added`, `cpm.emailed`, `comment.added`, `document.uploaded|verified`. Hook points are registered in `platform.ts` (`origination.credit-approval-controls`, `origination.credit-approval-sync` are internal hooks); individual hook point names: Not determined from code in the time available.

## Integration points
Credit bureaus and CRMS pull (simulated, `origination.bureau.pulled`), OCR of financial statements (mock extraction in `data.ts`), e-mail of the CPM. Entry in `docs/integration-points.md`: Not determined from code.

## Open questions
CPM1 (CPM template), PA-1 (reroute screen entry point), DASH-T5-4 (ownership of past-SLA applications).

## Known gaps
- Reroute has no screen (action and rules exist in `reroute.ts`).
- Credit-admin "My queue" and "My applications" tabs are not merged (nav hides `/origination?scope=created` for several roles).
- Rating weights used by the CPM and 360 RAR and the 100% minimum cover are demo values.
- Committee decision is not part of the credit approval operation (see Committee).
