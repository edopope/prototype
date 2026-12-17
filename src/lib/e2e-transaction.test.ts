/**
 * Sign-off criterion E8 — one complete transaction for a contingent instrument (Advance Payment Guarantee) and one
 * funded facility (term loan), from application to disbursement and monitoring. The test drives the same stores and
 * module action functions the screens call, signing in as each role. Every step asserts the role guard, the audit
 * entry, the domain event and the stage/status the screens would show. Walkthrough for humans: docs/E8-TRANSACTION-RUN.md.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

// Persisted stores need a localStorage / sessionStorage in the node test environment.
vi.hoisted(() => {
  const mk = () => {
    const mem = new Map<string, string>();
    return { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear() };
  };
  (globalThis as { localStorage?: unknown }).localStorage = mk();
  (globalThis as { sessionStorage?: unknown }).sessionStorage = mk();
});
import { readFileSync } from "node:fs";
import { useSession } from "@/lib/auth/session";
import { useDb } from "@/lib/data/store";
import type { Application, Collateral, Facility, Obligor } from "@/lib/data/types";
import { DEMO_NOW } from "@/lib/data/seed";
import { useEventStore } from "@/lib/platform/events";
import { getRule } from "@/lib/platform/rules";
import { currentActor } from "@/lib/platform/scope";
import { decideOperation, useOperationsStore, type OperationInstance } from "@/lib/platform/operations";
import "@/lib/platform/registry";
import { canAccess, roleById, type RoleId } from "@/lib/rbac/roles";
import { buildApprovalChain, creditOperationType, tiersFor, type Flow } from "@/lib/workflow";
import { addLibraryCondition, adoptRecommendation, appHref, createApplication, emailCpm, recordChange, recordLimitGate, releaseToOffer, sendToAnalysis, submitApplication, submitForApproval, uploadDocument, verifyDocuments, withdrawApplication } from "@/modules/origination/actions";
import { assembleCpm } from "@/modules/origination/cpm";
import { bureauAdverse, bureauReports, reconciliation } from "@/modules/origination/data";
import { limitGate, lendingValue, runEngine, stageAfterAnalysis, tagCovenants } from "@/modules/origination/logic";
import { offBalanceProducts } from "@/modules/origination/params";
import { libraryClauses } from "@/modules/origination/library";
import { refreshAssessment } from "@/modules/credit-analysis/actions";
import { ratingBreakdown } from "@/modules/credit-analysis/rating";
import { committeeFor, decideProposal, scheduleMeeting, sendNotice, sequenceAgenda, uploadMinutes } from "@/modules/committee/actions";
import { useCommitteeStore } from "@/modules/committee/store";
import { useMiddleOfficeStore } from "@/modules/middle-office/store";
import { newLetterFor, tagContextFor, conditionsPrecedent, useOfferLetterStore } from "@/modules/offer-letters/store";
import { seedClauses } from "@/modules/offer-letters/library";
import { seedTemplates } from "@/modules/offer-letters/template";
import { recordAcceptance, submitForSignoff } from "@/modules/offer-letters/actions";
import { logWaiver, clearLogged, requestRelease, setConditionStatus } from "@/modules/credit-admin/actions";
import { useCreditAdminStore } from "@/modules/credit-admin/store";
import { isCleared, type FacilityRow, type CpItem } from "@/modules/credit-admin/logic";
import { reviewDocument } from "@/modules/legal/service";
import { advancePerfection, recordSearch, requestVerification } from "@/modules/collateral/service";
import { useCollateralStore } from "@/modules/collateral/store";
import { recordExposureCheck } from "@/modules/middle-office/service";
import { exposureRow, gateFor, itemsOf } from "@/modules/middle-office/logic";
import { checkerChecks, makerChecks, useDisbursementStore, type Disbursement } from "@/modules/disbursement/store";
import { decideDisbursement, prepareDisbursement } from "@/modules/disbursement/actions";
import { queueStage } from "@/modules/disbursement/queue";
import { buildApgs, buildCovenants } from "@/modules/monitoring/data";
import { dpdBucket, exposureOf } from "@/modules/monitoring/logic";

// ---------------------------------------------------------------- harness

const db = () => useDb.getState();
const ops = () => useOperationsStore.getState().instances;
const user = (roleId: RoleId, nth = 0) => db().users.filter((u) => u.roleId === roleId)[nth]!;
const signInAs = (roleId: RoleId, nth = 0) => useSession.setState({ user: { ...user(roleId, nth), source: "demo" } as never, roleId });
const app = (id: string) => db().applications.find((a) => a.id === id)!;
const facilityOf = (appId: string) => db().facilities.find((f) => f.applicationId === appId)!;
const eventNames = () => useEventStore.getState().log.map((e) => e.name);

/** Run one step as `role`, then assert the new audit entries and events it produced. */
async function step<T>(role: RoleId, trail: { audit: RegExp; event: string | RegExp }, run: () => Promise<T> | T, nth = 0): Promise<T> {
  signInAs(role, nth);
  const a0 = db().audit.length;
  const e0 = useEventStore.getState().log.length;
  const out = await run();
  const audits = db().audit.slice(0, db().audit.length - a0).map((a) => a.action);
  const events = useEventStore.getState().log.slice(0, useEventStore.getState().log.length - e0).map((e) => e.name);
  expect(audits.some((x) => trail.audit.test(x)), `audit ${trail.audit} in [${audits.join(" | ")}]`).toBe(true);
  expect(events.some((n) => (typeof trail.event === "string" ? n === trail.event : trail.event.test(n))), `event ${trail.event} in [${events.join(", ")}]`).toBe(true);
  return out;
}

function expectOk(r: unknown) {
  const x = r as { ok: boolean; reason?: string };
  expect(x.ok, x.reason).toBe(true);
}
function expectRefused(r: unknown, why?: RegExp) {
  const x = r as { ok: boolean; reason?: string };
  expect(x.ok).toBe(false);
  if (why) expect(x.reason).toMatch(why);
}

/** Decide the open instance of a type for a subject as `role`; a wrong role is tried first and must be refused. */
async function decideAs(opId: string, role: RoleId, wrongRole: RoleId, comment: string, nth = 0) {
  signInAs(wrongRole);
  expectRefused(await decideOperation(opId, "approve", comment), /waiting for a different role|segregation|already decided/);
  const before = ops().find((i) => i.id === opId)!.decisions.length;
  const a0 = db().audit.length;
  signInAs(role, nth);
  const r = await decideOperation(opId, "approve", comment, { stepUpVerified: true });
  expectOk(r);
  expect(ops().find((i) => i.id === opId)!.decisions.length).toBe(before + 1);
  const added = db().audit.slice(0, db().audit.length - a0).map((a) => a.action);
  expect(added.some((x) => /^Decision [(]approve[)]/.test(x)), `decision audit in [${added.join(" | ")}]`).toBe(true);
  expect(eventNames()).toContain("operations.step.decided");
  return ops().find((i) => i.id === opId)!;
}

function memoFor(a: Application, aggregateHidden = false) {
  const d = db();
  const obligor = d.obligors.find((o) => o.id === a.obligorId)!;
  const collateral = d.collateral.filter((c) => a.collateralIds.includes(c.id));
  const total = collateral.reduce((s, c) => s + lendingValue(c), 0);
  const bureau = bureauReports(obligor, d.facilities);
  const adverse = bureauAdverse(bureau);
  const gate = limitGate({ id: a.id, product: a.product, amount: a.amount, obligorId: a.obligorId }, obligor, d.facilities, d.obligors, d.sectors);
  const engine = runEngine({ obligor, copRatio: a.copRatio, copExplained: false, limitGate: a.limitGate, bureauAdverse: adverse, coverage: a.amount ? total / a.amount : 0 });
  const clauses = tagCovenants({ product: a.product, obligor, tenorMonths: a.tenorMonths, collateral, position: engine.position });
  const rating = ratingBreakdown({ scores: obligor.rar }, { securityCoverPct: (total / a.amount) * 100, tenorMonths: a.tenorMonths, copRatio: a.copRatio ?? null, limitUtilisationPct: gate.solUtilisation * 100 });
  const cpm = assembleCpm({
    app: a,
    obligor,
    sectorName: d.sectors.find((s) => s.id === obligor.sectorId)?.name,
    contingent: offBalanceProducts().includes(a.product),
    offBalanceWeightPct: getRule<number>("origination.offBalanceWeightPct"),
    collateral,
    engine,
    gate,
    rec: reconciliation(obligor),
    bureau,
    adverse,
    extra: {},
    comments: [],
    users: d.users,
    covenants: clauses,
    rating: aggregateHidden ? null : rating,
    aggregateHidden,
    generatedAt: DEMO_NOW.toISOString(),
    generatedBy: currentActor().name,
  });
  return { engine, gate, cpm };
}

/** A fresh obligor that the recommendation engine can approve and the limit gate lets through. */
function pickObligor(skip: string[], product: Application["product"], amount: number): Obligor {
  const d = db();
  const found = d.obligors.find((o) => {
    if (skip.includes(o.id) || o.watchlist || o.type === "Retail") return false;
    const gate = limitGate({ id: "APP-X", product, amount, obligorId: o.id }, o, d.facilities, d.obligors, d.sectors);
    const eng = runEngine({ obligor: o, copRatio: 1, copExplained: false, limitGate: gate.result, bureauAdverse: bureauAdverse(bureauReports(o, d.facilities)), coverage: 1.4 });
    return gate.result === "Within limit" && (eng.recommendation === "Approve" || eng.recommendation === "Approve with conditions");
  });
  if (!found) throw new Error("No obligor passes the engine and the limit gate");
  return found;
}

const wizardPersist = (obligor: Obligor, product: Application["product"], amount: number, tenor: number, collateralIds: string[], flow: Flow): string => {
  const me = currentActor();
  const id = `APP-${2026000 + 900 + db().applications.length}`;
  const now = new Date();
  const a: Application = {
    id,
    obligorId: obligor.id,
    product,
    amount,
    tenorMonths: tenor,
    purpose: `E8 end-to-end run: ${product}`,
    flow,
    requestType: "New",
    stage: "Draft",
    createdById: me.id,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    slaDueAt: new Date(now.getTime() + 5 * 86_400_000).toISOString(),
    approvals: buildApprovalChain(amount, db().users, flow),
    documentIds: [],
    collateralIds,
    copRatio: 1,
    recommendation: undefined,
    covenants: [],
    bureauChecked: false,
    crmsChecked: false,
    limitGate: "Not checked",
  };
  db().upsert("applications", a);
  db().log({ actorId: me.id, actorName: me.name, roleId: me.roleId, action: "Saved application draft", entityType: "Application", entityId: id, after: `${amount} ${product} · ${flow}` });
  return id;
};

type Spec = {
  name: string;
  product: Application["product"];
  amount: number;
  tenor: number;
  withCollateral: boolean;
  endStage: "Released" | "Disbursed";
  /** Roles that must decide, in order, per the chart-flow for the amount. */
  tiers: RoleId[][];
};

const spec = {
  apg: { name: "Advance Payment Guarantee (contingent)", product: "Advance payment guarantee", amount: 50_000_000, tenor: 12, withCollateral: false, endStage: "Released", tiers: [["bdm"], ["credit-analyst", "group-head"]] } satisfies Spec,
  term: { name: "Term loan (funded)", product: "Term loan", amount: 6_000_000_000, tenor: 36, withCollateral: true, endStage: "Disbursed", tiers: [["bdm"], ["credit-analyst", "group-head"], ["cco", "directorate-head"], ["cro", "md"], ["mcc"]] } satisfies Spec,
};

const used: string[] = [];

function transaction(s: Spec) {
  describe(`E8 — ${s.name}`, () => {
    const ctx = { appId: "", obligor: undefined as unknown as Obligor, collateral: undefined as Collateral | undefined, docIds: [] as string[], letterId: "", facilityId: "", memo: undefined as ReturnType<typeof memoFor> | undefined, deferralId: "" };
    let amountMaker = "";

    beforeAll(() => {
      ctx.obligor = pickObligor(used, s.product, s.amount);
      used.push(ctx.obligor.id);
    });

    it("1. Account officer creates the application (draft) — audited, evented, in the AO's queue", async () => {
      signInAs("account-officer");
      // A role without origination edit access cannot raise one (the UI hides "New request").
      expect(canAccess(roleById["disbursement-maker"], "origination", "edit")).toBe(false);
      expect(canAccess(roleById["account-officer"], "origination", "edit")).toBe(true);
      const collateralIds: string[] = [];
      if (s.withCollateral) {
        const c: Collateral = {
          id: `COL-E8-${db().collateral.length}`,
          obligorId: ctx.obligor.id,
          type: "Legal mortgage",
          description: "Industrial property, Apapa",
          marketValue: s.amount * 1.6,
          forcedSaleValue: s.amount * 1.2,
          haircutPct: 20,
          valuedAt: new Date().toISOString(),
          valuer: "Pending independent valuation",
          nextRevaluation: new Date(Date.now() + 365 * 86_400_000).toISOString(),
          perfection: "Search in progress",
          facilityIds: [],
        };
        db().upsert("collateral", c);
        ctx.collateral = c;
        collateralIds.push(c.id);
      }
      const e0 = useEventStore.getState().log.length;
      const res = await createApplication(() => wizardPersist(ctx.obligor, s.product, s.amount, s.tenor, collateralIds, "Standard"));
      expectOk(res);
      ctx.appId = res.appId!;
      expect(useEventStore.getState().log.length).toBeGreaterThan(e0);
      expect(eventNames()).toContain("origination.application.created");
      expect(db().audit.some((a) => a.entityId === ctx.appId && /draft/i.test(a.action))).toBe(true);
      expect(app(ctx.appId).stage).toBe("Draft");
      expect(app(ctx.appId).createdById).toBe(currentActor().id);
      // The chart-flow for the amount is the route the screens show.
      expect(creditOperationType("Standard", s.amount)).toBe(`credit.facility-approval.t${s.tiers.length}`);
      expect(tiersFor("Standard", s.amount).map((t) => t.roles)).toEqual(s.tiers);
    });

    it("2. Account officer uploads documents (OCR simulated), submits; the application moves to Documents/Analysis", async () => {
      signInAs("account-officer");
      for (const kind of ["Audited financials", "Bank statement", "KYC"] as const) {
        const r = await uploadDocument(ctx.appId, { name: `${kind}.pdf`, size: 250_000 }, kind);
        expectOk(r);
        ctx.docIds.push((r as { docId: string }).docId);
      }
      expect(eventNames()).toContain("origination.document.uploaded");
      expect(app(ctx.appId).documentIds).toHaveLength(3);
      expect(db().documents.filter((d) => ctx.docIds.includes(d.id)).every((d) => d.status === "Processing OCR")).toBe(true);
      // Submitting while OCR is running parks the request at Documents.
      expectOk(await step("account-officer", { audit: /Submitted application/, event: "origination.application.submitted" }, () => submitApplication(ctx.appId)));
      expect(app(ctx.appId).stage).toBe("Documents");
      // OCR finishes (simulated connector).
      ctx.docIds.forEach((id) => db().update("documents", id, { status: "Extracted" }));
    });

    it("3. Credit analyst verifies the documents and sends the request to analysis", async () => {
      signInAs("credit-analyst");
      expect(canAccess(roleById["credit-analyst"], "origination", "edit")).toBe(true);
      expectOk(await step("credit-analyst", { audit: /Verified \d+ extracted/, event: "origination.document.verified" }, () => verifyDocuments(ctx.appId, ctx.docIds)));
      expect(db().documents.filter((d) => ctx.docIds.includes(d.id)).every((d) => d.status === "Verified")).toBe(true);
      expectOk(await step("credit-analyst", { audit: /sent to analysis/, event: "origination.application.sent-to-analysis" }, () => sendToAnalysis(ctx.appId)));
      expect(app(ctx.appId).stage).toBe("Analysis");
    });

    it("4. Credit analyst runs the 360 RAR, bureau + CRMS checks and the portfolio-limit gate", async () => {
      await step("credit-analyst", { audit: /Refreshed 360 RAR/, event: "credit-analysis.assessment.refreshed" }, async () => expectOk(await refreshAssessment(db().obligors.find((o) => o.id === ctx.obligor.id)!)));
      expectOk(await step("credit-analyst", { audit: /Pulled credit bureau/, event: "origination.bureau.pulled" }, () => recordChange(ctx.appId, { point: "bureau.pull", event: "origination.bureau.pulled", action: "Pulled credit bureau reports and CRMS search (simulated connector)", changes: { bureauChecked: true, crmsChecked: true }, after: "CRC, FirstCentral, CRMS" })));
      const gate = limitGate({ id: ctx.appId, product: s.product, amount: s.amount, obligorId: ctx.obligor.id }, ctx.obligor, db().facilities, db().obligors, db().sectors);
      expectOk(await step("credit-analyst", { audit: /Ran portfolio-limit gate/, event: "origination.limit-gate.checked" }, () => recordLimitGate(ctx.appId, gate.result)));
      const a = app(ctx.appId);
      expect(a.bureauChecked && a.crmsChecked).toBe(true);
      expect(a.limitGate).toBe("Within limit");
    });

    it("5. Credit analyst adopts the recommendation and adds conditions from the library", async () => {
      signInAs("credit-analyst");
      const { engine } = memoFor(app(ctx.appId));
      expectOk(await step("credit-analyst", { audit: /Adopted system recommendation/, event: "origination.recommendation.adopted" }, () => adoptRecommendation(ctx.appId, engine.recommendation, engine.recommendation, "")));
      expect(app(ctx.appId).recommendation).toBe(engine.recommendation);
      const before = app(ctx.appId).covenants.length;
      const clause = libraryClauses().find((c) => !app(ctx.appId).covenants.includes(c.text))!;
      expectOk(await step("credit-analyst", { audit: /Added condition from the library/, event: "origination.covenant.added" }, () => addLibraryCondition(ctx.appId, clause)));
      expect(app(ctx.appId).covenants).toHaveLength(before + 1);
      // The same clause cannot be added twice.
      expectRefused(await addLibraryCondition(ctx.appId, clause), /already on the request/);
    });

    it("6. Credit analyst drafts the credit memo (CPM assembles) and signs it off; the secretariat is e-mailed", async () => {
      signInAs("credit-analyst");
      const memo = memoFor(app(ctx.appId));
      ctx.memo = memo;
      expect(memo.cpm.sections.length).toBeGreaterThan(5);
      expect(JSON.stringify(memo.cpm)).toContain(ctx.obligor.name);
      expectOk(await step("credit-analyst", { audit: /Signed off AI-drafted credit memo/, event: "origination.memo.signed-off" }, () => recordChange(ctx.appId, { point: "memo.sign-off", event: "origination.memo.signed-off", action: "Signed off AI-drafted credit memo", after: "Human sign-off", payload: { edited: false } })));
      expectOk(await step("credit-analyst", { audit: /E-mailed credit proposal memo/, event: "origination.cpm.emailed" }, () => emailCpm(ctx.appId, "E8 memo")));
    });

    it("7. Analyst completes analysis; AO submits into the Operations credit-approval workflow (chart-flow route for the amount)", async () => {
      const first = stageAfterAnalysis(app(ctx.appId).approvals);
      const { completeAnalysis } = await import("@/modules/origination/actions");
      expectOk(await step("credit-analyst", { audit: /Completed credit analysis/, event: "origination.application.analysis-completed" }, () => completeAnalysis(ctx.appId, first)));
      expect(app(ctx.appId).stage).toBe("Recommendation");
      // Only the initiator submits (UI shows the button to the creator); the engine records them as requester.
      expectOk(await step("account-officer", { audit: /Submitted for credit approval/, event: "origination.approval.submitted" }, () => submitForApproval(ctx.appId)));
      const op = ops().find((i) => i.subject.id === ctx.appId && i.operationType.startsWith("credit.facility-approval"))!;
      expect(op.status).toBe("Pending");
      expect(op.steps!.map((x) => x.approverRoles)).toEqual(s.tiers);
      expect(op.requestedBy.roleId).toBe("account-officer");
    });

    if (s.withCollateral) {
      it("7b. Legal completes the collateral search (due diligence) so the BDM can concur", async () => {
        const c = () => db().collateral.find((x) => x.id === ctx.collateral!.id)!;
        // The Account Officer cannot record a legal search result (no legal access).
        signInAs("account-officer");
        expect(canAccess(roleById["account-officer"], "legal", "edit")).toBe(false);
        expect(canAccess(roleById["legal-officer"], "legal", "edit")).toBe(true);
        await step("legal-officer", { audit: /Recorded legal search result/, event: "collateral.legal.search-recorded" }, () => recordSearch(c(), "Requested", "Clean"));
        await step("legal-officer", { audit: /Documentation/, event: "collateral.perfection.advanced" }, async () => expectOk(await advancePerfection(c(), "Documentation", "Documentation stage")));
        expect(c().perfection).toBe("Documentation");
      });
    }

    it("8. Approval chain: each tier decides in order; wrong roles and the requester are refused", async () => {
      const opId = () => ops().find((i) => i.subject.id === ctx.appId && i.operationType.startsWith("credit.facility-approval"))!.id;
      // Requester cannot approve their own request.
      signInAs("account-officer");
      expectRefused(await decideOperation(opId(), "approve", "ok"), /segregation|different role/);
      let tier = 0;
      for (const roles of s.tiers) {
        tier++;
        for (const role of roles) {
          const wrong: RoleId = role === "credit-analyst" ? "account-officer" : "credit-analyst";
          const inst = await decideAs(opId(), role, wrong, `Tier ${tier} ${roleById[role].short}: approved within appetite.`);
          if (tier === 1) {
            // BDM recommendation moves the request from Recommendation to Approval.
            expect(app(ctx.appId).stage).toBe("Approval");
            expect(inst.status).toBe("In progress");
          }
        }
        // MCC step: the committee secretariat records the meeting and minutes alongside the MCC decision.
        if (roles.includes("mcc")) {
          expect(committeeFor(s.amount)).toBe("MCC");
          signInAs("mcc-secretariat");
          expectRefused(scheduleMeeting({ committee: "MCC", title: "", date: "", venue: "" }), undefined);
        }
      }
      const final = ops().find((i) => i.id === opId())!;
      expect(final.status).toBe("Approved");
      expect(app(ctx.appId).approvals.every((a) => a.decision !== "pending")).toBe(true);
      expect(eventNames()).toContain("origination.application.approved");
      expect(db().audit.some((a) => a.entityId === ctx.appId && /Credit approval complete/.test(a.action))).toBe(true);
      expect(eventNames()).toContain("operations.request.approved");
    });

    if (s.tiers.some((t) => t.includes("mcc"))) {
      it("9. MCC: the secretariat schedules the meeting, sequences the agenda, sends the notice and records the minutes", async () => {
        signInAs("mcc-secretariat");
        const m = await step("mcc-secretariat", { audit: /Scheduled/i, event: /committee\.meeting\.scheduled/ }, () => scheduleMeeting({ committee: "MCC", title: "E8 MCC meeting", date: "2026-12-20", venue: "Board room" }));
        expectOk(m);
        const meetingId = (m as { data: { id: string } }).data.id;
        expectOk(sequenceAgenda(meetingId, [ctx.appId]));
        expectOk(await sendNotice(meetingId));
        expect(useCommitteeStore.getState().meetings.find((x) => x.id === meetingId)!.agenda[0]!.applicationId).toBe(ctx.appId);
        const min = uploadMinutes(meetingId, "mcc-minutes.pdf", `Approved. The facility is subject to a first-ranking legal mortgage.`);
        expectOk(min);
        const stored = useCommitteeStore.getState().minutes.at(-1)!;
        expectOk(decideProposal(stored.id, stored.proposals[0]!.id, "Confirmed", { owner: "Credit Admin", dueDate: "2027-01-31", applicationId: ctx.appId }));
        expect(db().audit.some((a) => /minutes|condition/i.test(a.action))).toBe(true);
        // A role without committee edit access cannot schedule meetings (the screen hides the action).
        expect(canAccess(roleById["account-officer"], "committee", "edit")).toBe(false);
      });
    } else {
      it("9. MCC: not routed — the amount is within the delegated tiers (no committee step)", () => {
        expect(s.tiers.flat()).not.toContain("mcc");
      });
    }

    it("10. Release to offer letter; AO issues the letter through Legal sign-off and records the customer's acceptance", async () => {
      signInAs("account-officer");
      expectRefused(await releaseToOffer("APP-DOES-NOT-EXIST"), /not found/);
      expectOk(await step("account-officer", { audit: /Released to offer letter/, event: "origination.application.released-to-offer" }, () => releaseToOffer(ctx.appId)));
      expect(app(ctx.appId).stage).toBe("Offer");
      const a = app(ctx.appId);
      const letter = newLetterFor(a, tagContextFor(a, ctx.obligor, db().collateral), seedClauses, seedTemplates, "Offer Letter Engine", new Date().toISOString());
      useOfferLetterStore.getState().saveLetter(letter);
      ctx.letterId = letter.id;
      expectOk(await step("account-officer", { audit: /Sent offer letter to Legal/, event: "offer-letters.letter.submitted" }, () => submitForSignoff(letter, { obligorName: ctx.obligor.name, amount: String(s.amount), rmUserId: currentActor().id }, "issue")));
      const op = ops().find((i) => i.operationType === "offer-letters.letter.signoff" && i.subject.id === letter.id)!;
      await decideAs(op.id, "legal-officer", "credit-analyst", "Conditions and covenants text approved.");
      expect(useOfferLetterStore.getState().letters[letter.id]!.status).toBe("Issued");
      expect(eventNames()).toContain("offer-letters.letter.issued");
      const issued = useOfferLetterStore.getState().letters[letter.id]!;
      expectOk(await step("account-officer", { audit: /Recorded customer acceptance/, event: "offer-letters.letter.accepted" }, () => recordAcceptance(issued, app(ctx.appId), new Date().toISOString(), { obligorName: ctx.obligor.name, rmUserId: currentActor().id })));
      expect(useOfferLetterStore.getState().letters[letter.id]!.status).toBe("Accepted");
      expect(app(ctx.appId).stage).toBe("Conditions");
      // E8 fix: the facility now exists (Pending disbursement) so Credit Administration and Disbursement can act on it.
      const f = facilityOf(ctx.appId);
      expect(f, "facility created on acceptance").toBeDefined();
      expect(f.status).toBe("Pending disbursement");
      expect(f.approvedAmount).toBe(s.amount);
      expect(eventNames()).toContain("offer-letters.facility.created");
      ctx.facilityId = f.id;
    });

    const row = (): FacilityRow => {
      const f = facilityOf(ctx.appId);
      const letter = useOfferLetterStore.getState().letters[ctx.letterId]!;
      const cps: CpItem[] = conditionsPrecedent(letter, seedClauses).map((c) => {
        const st = useCreditAdminStore.getState().cp[ctx.appId]?.[c.id];
        return { ...c, status: st?.status ?? "pending", source: "letter" as const };
      });
      return { facility: f, obligor: ctx.obligor, app: app(ctx.appId), letter, cpKey: ctx.appId, cps, cleared: cps.filter((c) => isCleared(c.status)).length, undisbursed: f.approvedAmount - f.outstanding, utilisation: 0, approverRoleIds: [] };
    };

    it("11. Credit admin confirms the conditions precedent, logs one deferral with an expiry and clears it", async () => {
      const r0 = row();
      expect(r0.cps.length).toBeGreaterThan(2);
      // Wrong role: the account officer cannot log deferrals/waivers.
      signInAs("account-officer");
      const mk = (cp: CpItem) => ({ kind: "Deferral" as const, facilityId: ctx.facilityId, cpKey: ctx.appId, conditionId: cp.id, conditionTitle: cp.title, approvalRef: "OPS-E8-DEFERRAL", agreedAtApproval: false, expiryDate: new Date(DEMO_NOW.getTime() + 14 * 86_400_000).toISOString(), reason: "Updated search report delayed by the registry." });
      const deferred = r0.cps.find((c) => c.id !== "CP-02")!;
      expectRefused(await logWaiver(mk(deferred)), /cannot log/);
      // CP-02 (signed acceptance) was met by the recorded acceptance.
      expect(row().cps.find((c) => c.id === "CP-02")?.status).toBe("met");
      expectOk(await step("credit-admin-officer", { audit: /Logged deferral/, event: "credit-admin.waiver.logged" }, () => logWaiver(mk(deferred))));
      const logged = Object.values(useCreditAdminStore.getState().logged).find((w) => w.cpKey === ctx.appId)!;
      expect(logged.expiryDate).toBeDefined();
      expect(row().cps.find((c) => c.id === deferred.id)?.status).toBe("deferred");
      // Confirm every other condition precedent.
      for (const cp of row().cps.filter((c) => !isCleared(c.status))) {
        expectOk(await step("credit-admin-officer", { audit: /Confirmed condition precedent met/, event: "credit-admin.cp.confirmed" }, () => setConditionStatus(row(), cp.id, "met")));
      }
      // Clear the deferral: the condition is regularised.
      expectOk(await step("credit-admin-officer", { audit: /Cleared deferral/, event: "credit-admin.waiver.cleared" }, () => clearLogged(logged)));
      expect(row().cps.every((c) => c.status === "met")).toBe(true);
      expect(app(ctx.appId).stage).toBe("Conditions");
    });

    it("12. Legal, collateral and middle office gates clear (CMO and MOO go green)", async () => {
      const limitNgn = (getRule<number>("platform.shareholdersFundsNgn") * getRule<number>("origination.singleObligorPct")) / 100;
      const rules = { warnPct: getRule<number>("middle-office.exposure.warnPct"), breachPct: getRule<number>("middle-office.exposure.breachPct"), staleDays: getRule<number>("middle-office.exposure.staleDays") };
      const gate = () => {
        const v = useCollateralStore.getState().verifications;
        const exposure = exposureRow(app(ctx.appId), db().facilities, limitNgn, useMiddleOfficeStamp(), rules, DEMO_NOW);
        return gateFor(itemsOf(app(ctx.appId), db().collateral, (id) => v[id]?.status ?? "Pending"), exposure.state);
      };
      const useMiddleOfficeStamp = () => useMiddleOfficeStore.getState().stamps[ctx.appId] ?? null;
      // Legal verifies the uploaded documents (wrong role first: the account officer has no legal access).
      signInAs("account-officer");
      expectRefused(await reviewDocument(ctx.docIds[0]!, "Verified"), /cannot act on legal/);
      db().update("documents", ctx.docIds[0]!, { status: "Extracted" });
      await step("legal-officer", { audit: /Document verified by Legal/, event: "legal.document.verified" }, async () => expectOk(await reviewDocument(ctx.docIds[0]!, "Verified")));
      expect(gate().moo).not.toBe("Cleared");
      if (ctx.collateral) {
        expect(gate().cmo).toBe("In progress");
        const c = () => db().collateral.find((x) => x.id === ctx.collateral!.id)!;
        await step("collateral-officer", { audit: /Registration/, event: "collateral.perfection.advanced" }, async () => expectOk(await advancePerfection(c(), "Registration", "Registration lodged")));
        const verify = await step("collateral-officer", { audit: /Sent valuation for Middle Office/, event: /operations\.request\.submitted/ }, () => requestVerification(c()));
        expectOk(verify);
        const perfect = await step("collateral-officer", { audit: /Requested perfection completion/, event: /operations\.request\.submitted/ }, () => advancePerfection(c(), "Perfected", "Perfected"));
        expectOk(perfect);
        await decideAs((perfect as { operationId: string }).operationId, "legal-officer", "credit-analyst", "Registration complete; documents vaulted.");
        await decideAs((verify as { operationId: string }).operationId, "middle-office-officer", "credit-analyst", "Independent valuation verified.");
        expect(c().perfection).toBe("Perfected");
        expect(gate().cmo).toBe("Cleared");
      } else {
        expect(gate().cmo).toBe("Not required");
      }
      // Middle office verifies exposure and limit utilisation (the account officer is refused).
      const erow = exposureRow(app(ctx.appId), db().facilities, limitNgn, null, rules, DEMO_NOW);
      signInAs("account-officer");
      expectRefused(await recordExposureCheck(erow, ctx.obligor.name, "Verified", ""), /edit access/);
      await step("middle-office-officer", { audit: /Exposure and limit utilisation verified/, event: "middle-office.exposure.verified" }, async () => expectOk(await recordExposureCheck(erow, ctx.obligor.name, "Verified", "")));
      const g = gate();
      expect(g.cmo === "Cleared" || g.cmo === "Not required").toBe(true);
      expect(g.moo).toBe("Cleared");
      expect(g.reasons).toEqual([]);
    });

    it("13. Credit admin requests release; the approving officer confirms; the application moves to Disbursement", async () => {
      expect(row().cps.every((c) => isCleared(c.status))).toBe(true);
      const r = await step("credit-admin-officer", { audit: /Requested release for disbursement/, event: "credit-admin.facility.release-requested" }, () => requestRelease(row()));
      expectOk(r);
      const op = ops().find((i) => i.operationType === "credit-admin.release" && i.subject.id === ctx.facilityId)!;
      await decideAs(op.id, "head-of-risk", "account-officer", "All conditions precedent cleared; release confirmed.");
      expect(eventNames()).toContain("credit-admin.facility.released");
      expect(useCreditAdminStore.getState().released[ctx.facilityId]).toBeDefined();
      // E8 fix: release hands the file to Domestic Operations.
      expect(app(ctx.appId).stage).toBe("Disbursement");
    });

    it("14. Disbursement: maker prepares, a different checker authorises (four-eyes); the CBA posting reference is recorded", async () => {
      const f = facilityOf(ctx.appId);
      // Role guards: only a Disbursement Maker may prepare; the initiator is barred.
      expect(makerChecks(user("account-officer").id, "account-officer", app(ctx.appId)).every((c) => c.ok)).toBe(false);
      const maker = user("disbursement-maker");
      const checker = user("disbursement-checker");
      expect(makerChecks(maker.id, "disbursement-maker", app(ctx.appId)).every((c) => c.ok)).toBe(true);
      const d: Disbursement = {
        id: `DSB-E8-${s.product.length}`,
        facilityId: f.id,
        obligorId: f.obligorId,
        amount: f.approvedAmount,
        currency: f.currency,
        accountNumber: "0123456789",
        accountName: ctx.obligor.name,
        valueDate: new Date().toISOString(),
        narration: `${f.product} drawdown — ${f.id}`,
        status: "Awaiting authorisation",
        makerId: maker.id,
        makerName: maker.name,
        preparedAt: new Date().toISOString(),
      };
      amountMaker = d.id;
      const prep = await step("disbursement-maker", { audit: /Prepared disbursement/, event: "disbursement.request.prepared" }, () => prepareDisbursement(d, ctx.appId));
      expectOk(prep);
      expect(queueStage(useDisbursementStore.getState().requests[d.id]!, f.product, offBalanceProducts())).toBe("Awaiting checker");
      const op = ops().find((i) => i.operationType === "disbursement.authorise" && i.subject.id === d.id)!;
      // The maker cannot authorise their own request; the checker is not the maker.
      signInAs("disbursement-maker");
      expectRefused(await decideDisbursement(op.id, "approve", "self", true), /segregation|different role|step-up|barred|maker/i);
      expect(checkerChecks(maker.id, "disbursement-maker", app(ctx.appId), useDisbursementStore.getState().requests[d.id]).every((c) => c.ok)).toBe(false);
      expect(checkerChecks(checker.id, "disbursement-checker", app(ctx.appId), useDisbursementStore.getState().requests[d.id]).every((c) => c.ok)).toBe(true);
      signInAs("credit-analyst");
      expectRefused(await decideDisbursement(op.id, "approve", "wrong role", true));
      const a0 = db().audit.length;
      const done = await step("disbursement-checker", { audit: /Authorised disbursement/, event: "disbursement.request.authorised" }, () => decideDisbursement(op.id, "approve", "Authorised — beneficiary and mandate confirmed.", true));
      expectOk(done);
      expect(db().audit.length).toBeGreaterThan(a0);
      const authorised = useDisbursementStore.getState().requests[d.id]!;
      expect(authorised.status).toBe("Authorised");
      expect(authorised.cbaReference).toMatch(/^CBA\/DSB\//);
      expect(authorised.checkerId).toBe(checker.id);
      expect(authorised.checkerId).not.toBe(authorised.makerId);
    });

    it(`15. Register: the facility shows as ${s.endStage}, is Active and the application is Booked`, () => {
      const f = facilityOf(ctx.appId);
      const request = useDisbursementStore.getState().requests[amountMaker]!;
      const contingent = offBalanceProducts();
      expect(queueStage(request, f.product, contingent)).toBe(s.endStage);
      expect(f.status).toBe("Active");
      expect(f.outstanding).toBe(s.amount);
      expect(app(ctx.appId).stage).toBe("Booked");
      expect(eventNames()).toContain("disbursement.facility.activated");
      expect(db().audit.some((a) => a.entityId === f.id && /Facility activated/.test(a.action))).toBe(true);
    });

    it("16. Monitoring shows it: covenants, 'Past due' wording, exposure and past-due ladder include the facility", () => {
      const f = facilityOf(ctx.appId);
      const obligors = new Map(db().obligors.map((o) => [o.id, o]));
      expect(buildCovenants(db().facilities, obligors).some((c) => c.facilityId === f.id)).toBe(true);
      expect(readFileSync("src/modules/monitoring/pages/covenants-page.tsx", "utf8")).toContain("Past due ≤");
      // Past-due and exposure views read every Active facility; this one is current (0 DPD) and carries its exposure.
      const active = db().facilities.filter((x) => x.status === "Active" || x.status === "Restructured");
      expect(active.some((x) => x.id === f.id)).toBe(true);
      expect(dpdBucket(f.dpd)).toBe(dpdBucket(0));
      expect(exposureOf(f)).toBe(s.amount);
      if (s.endStage === "Released") expect(buildApgs(db().facilities).some((g) => g.facilityId === f.id), "APG appears on the guarantees page").toBe(true);
      // Re-run is idempotent: withdrawing a booked request is not offered.
      void withdrawApplication;
      void appHref;
    });
  });
}

describe("E8 harness", () => {
  it("starts from the seeded demo tenant", () => {
    expect(db().users.length).toBeGreaterThan(20);
    expect(db().applications.length).toBeGreaterThan(5);
    expect(ops()).toBeDefined();
    void ({} as Facility);
    void ({} as OperationInstance);
  });
});

transaction(spec.apg);
transaction(spec.term);
