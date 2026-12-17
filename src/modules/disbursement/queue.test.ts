import { describe, expect, it } from "vitest";
import type { Application } from "@/lib/data/types";
import { planBatchApproval, queueStage, stageDefinitions } from "./queue";
import type { Disbursement } from "./store";

const req = (id: string, over: Partial<Disbursement> = {}): Disbursement => ({
  id, facilityId: `FAC-${id}`, obligorId: "OBL-1", amount: 1_000_000, currency: "NGN", accountNumber: "0123456789", accountName: "X", valueDate: "2026-12-01", narration: "n",
  status: "Awaiting authorisation", makerId: "MAKER", makerName: "Maker", preparedAt: "2026-12-01", ...over,
});
const contingent = ["Bank guarantee", "Trade finance (LC)"];
const plan = (requests: Disbursement[], actorId = "CHECKER", appOf: (f: string) => Application | undefined = () => undefined) =>
  planBatchApproval({ requests, actorId, stepUpThreshold: 5_000_000, applicationOf: appOf, operationIdOf: (r) => `OP-${r.id}` });

describe("disbursement queue stages", () => {
  it("maps request state to the four stage labels", () => {
    expect(queueStage(req("1"), "Term loan", contingent)).toBe("Awaiting checker");
    expect(queueStage(req("2", { status: "Authorised" }), "Term loan", contingent)).toBe("Awaiting CBA posting");
    expect(queueStage(req("3", { status: "Authorised", cbaReference: "C" }), "Bank guarantee", contingent)).toBe("Released");
    expect(queueStage(req("4", { status: "Authorised", cbaReference: "C" }), "Term loan", contingent)).toBe("Disbursed");
    expect(queueStage(req("5", { status: "Rejected" }), "Term loan", contingent)).toBeUndefined();
  });
  it("defines every stage", () => {
    expect(Object.keys(stageDefinitions)).toEqual(["Awaiting checker", "Awaiting CBA posting", "Released", "Disbursed"]);
  });
});

describe("batch approve all", () => {
  it("includes maker-processed items and excludes the checker's own preparations", () => {
    const p = plan([req("1"), req("2", { makerId: "CHECKER" })]);
    expect(p.eligible.map((e) => e.request.id)).toEqual(["1"]);
    expect(p.excluded).toEqual([{ request: expect.objectContaining({ id: "2" }), reason: "own preparation" }]);
  });
  it("excludes the facility initiator or recommender", () => {
    const app = { createdById: "CHECKER", approvals: [] } as unknown as Application;
    const p = plan([req("1")], "CHECKER", () => app);
    expect(p.eligible).toHaveLength(0);
    expect(p.excluded[0]?.reason).toBe("initiator or recommender");
  });
  it("leaves high-value items for individual step-up", () => {
    const p = plan([req("1", { amount: 9_000_000 })]);
    expect(p.excluded[0]?.reason).toBe("step-up required");
  });
  it("ignores items that are not awaiting the checker", () => {
    const p = plan([req("1", { status: "Authorised" }), req("2", { status: "Rejected" })]);
    expect(p.eligible).toHaveLength(0);
    expect(p.excluded).toHaveLength(0);
  });
  it("carries the operation id so each item is decided through the Operations workflow", () => {
    expect(plan([req("1")]).eligible[0]?.operationId).toBe("OP-1");
  });
});
