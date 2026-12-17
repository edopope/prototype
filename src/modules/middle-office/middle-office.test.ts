import { beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  const m = new Map<string, string>();
  (globalThis as unknown as { localStorage: unknown }).localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
});
import type { Application, Facility } from "@/lib/data/types";
import { useSession } from "@/lib/auth/session";
import { useDb } from "@/lib/data/store";
import { useEventStore } from "@/lib/platform/events";
import "@/lib/platform/registry";
import { exposureRow, gateFor, gateScope, nextOnboardingStatus, type ExposureStamp, type GateRow } from "./logic";
import { advanceOnboarding, recordExposureCheck, submitOnboarding } from "./service";
import { useMiddleOfficeStore } from "./store";

const rules = { warnPct: 90, breachPct: 100, staleDays: 30 };
const now = new Date("2026-11-10T09:00:00Z");
const app = { id: "APP-1", obligorId: "OBL-1", amount: 100, createdById: "U-AO" } as Application;
const fac = (o: Partial<Facility>) => ({ id: "FAC-1", obligorId: "OBL-1", product: "Term loan", approvedAmount: 500, outstanding: 400, status: "Active", ...o }) as Facility;

describe("exposure row", () => {
  it("adds the request to live exposure, ignores closed and own-application facilities", () => {
    const r = exposureRow(app, [fac({}), fac({ id: "F2", status: "Closed" }), fac({ id: "F3", applicationId: "APP-1" }), fac({ id: "F4", obligorId: "OBL-2" })], 1000, null, rules, now);
    expect(r.existingNgn).toBe(400);
    expect(r.exposureNgn).toBe(500);
    expect(r.utilisationPct).toBe(50);
    expect(r.level).toBe("Within limit");
    expect(r.state).toBe("Not verified");
  });
  it("flags near and over limit from the rules", () => {
    expect(exposureRow(app, [fac({})], 550, null, rules, now).level).toBe("Near limit");
    expect(exposureRow(app, [fac({})], 500, null, rules, now).level).toBe("Over limit");
  });
  it("marks a stamp stale when figures move or it ages out", () => {
    const stamp: ExposureStamp = { status: "Verified", by: "x", byId: "u", at: "2026-11-09T09:00:00Z", exposureNgn: 500, limitNgn: 1000, note: "" };
    expect(exposureRow(app, [fac({})], 1000, stamp, rules, now).state).toBe("Verified");
    expect(exposureRow(app, [fac({ outstanding: 300 })], 1000, stamp, rules, now).state).toBe("Stale");
    expect(exposureRow(app, [fac({})], 1000, { ...stamp, at: "2026-09-01T00:00:00Z" }, rules, now).state).toBe("Stale");
    expect(exposureRow(app, [fac({})], 1000, { ...stamp, status: "Queried" }, rules, now).state).toBe("Queried");
  });
});

describe("CMO / MOO gates", () => {
  it("clears both when perfected, verified and exposure verified: sits with the analyst", () => {
    const g = gateFor([{ id: "C1", perfection: "Perfected", verification: "Verified" }], "Verified");
    expect(g).toMatchObject({ cmo: "Cleared", moo: "Cleared", sitsWith: "Analyst" });
  });
  it("not required with no collateral; MOO waits on exposure", () => {
    expect(gateFor([], "Not verified")).toMatchObject({ cmo: "Not required", moo: "Pending", sitsWith: "Middle office" });
    expect(gateFor([], "Verified")).toMatchObject({ cmo: "Not required", moo: "Cleared", sitsWith: "Analyst" });
  });
  it("sits with Legal in search / documentation / defect", () => {
    expect(gateFor([{ id: "C1", perfection: "Documentation", verification: "Verified" }], "Verified").sitsWith).toBe("Legal");
    expect(gateFor([{ id: "C1", perfection: "Defective", verification: "Verified" }], "Verified")).toMatchObject({ cmo: "Defect", sitsWith: "Legal" });
  });
  it("sits with Collateral management in registration or after a queried valuation", () => {
    expect(gateFor([{ id: "C1", perfection: "Registration", verification: "Verified" }], "Verified")).toMatchObject({ cmo: "In progress", sitsWith: "Collateral management" });
    expect(gateFor([{ id: "C1", perfection: "Perfected", verification: "Queried" }], "Verified")).toMatchObject({ cmo: "Cleared", moo: "Queried", sitsWith: "Collateral management" });
  });
  it("a queried exposure makes MOO queried", () => {
    expect(gateFor([], "Queried").moo).toBe("Queried");
  });
});

describe("gate scope", () => {
  const row = (id: string, by: string, cmo: "Cleared" | "In progress", moo: "Cleared" | "Pending"): GateRow =>
    ({ app: { ...app, id, createdById: by }, obligorName: "", exposure: {} as GateRow["exposure"], gate: { cmo, moo, sitsWith: "Analyst", reasons: [] } });
  const rows = [row("A", "U-AO", "Cleared", "Pending"), row("B", "U-2", "In progress", "Cleared"), row("C", "U-AO", "In progress", "Pending")];
  it("account officers see only their own", () => expect(gateScope(rows, "account-officer", "U-AO").map((r) => r.app.id)).toEqual(["A", "C"]));
  it("CMO sees open CMO gates", () => expect(gateScope(rows, "collateral-officer", "x").map((r) => r.app.id)).toEqual(["B", "C"]));
  it("MOO sees open MOO gates", () => expect(gateScope(rows, "middle-office-officer", "x").map((r) => r.app.id)).toEqual(["A", "C"]));
});

describe("onboarding path", () => {
  it("moves submitted to KYC verified to approved", () => {
    expect(nextOnboardingStatus("Submitted")).toBe("KYC verified");
    expect(nextOnboardingStatus("KYC verified")).toBe("Approved");
    expect(nextOnboardingStatus("Approved")).toBeNull();
  });
});

function signIn(roleId: string) {
  useSession.setState({ user: { id: `U-${roleId}`, name: roleId, email: "x@y.z", source: "demo" }, roleId: roleId as never });
}
const eventNames = () => useEventStore.getState().log.map((e) => e.name);
const auditActions = () => useDb.getState().audit.map((a) => a.action);

describe("verification actions (permission, audit, event)", () => {
  const row = exposureRow(app, [fac({})], 1000, null, rules, now);
  beforeEach(() => useMiddleOfficeStore.getState().reset());

  it("refuses an officer without Middle office edit access", async () => {
    signIn("account-officer");
    const r = await recordExposureCheck(row, "Obligor", "Verified", "");
    expect(r.ok).toBe(false);
    expect(useMiddleOfficeStore.getState().stamps["APP-1"]).toBeUndefined();
  });

  it("verifies: stamps, audits and publishes", async () => {
    signIn("middle-office-officer");
    const r = await recordExposureCheck(row, "Obligor", "Verified", "Agrees to GL");
    expect(r.ok).toBe(true);
    expect(useMiddleOfficeStore.getState().stamps["APP-1"]?.status).toBe("Verified");
    expect(auditActions()).toContain("Exposure and limit utilisation verified (Middle office)");
    expect(eventNames()).toContain("middle-office.exposure.verified");
  });

  it("a query needs a reason", async () => {
    signIn("middle-office-officer");
    expect((await recordExposureCheck(row, "Obligor", "Queried", " ")).ok).toBe(false);
    expect((await recordExposureCheck(row, "Obligor", "Queried", "Limit not reconciled")).ok).toBe(true);
    expect(eventNames()).toContain("middle-office.exposure.queried");
  });

  it("onboarding: permission, steps, reject reason, audit and events", async () => {
    signIn("account-officer");
    expect(submitOnboarding({ name: "X", kind: "IDF company", rcNumber: "" }).ok).toBe(false);
    signIn("middle-office-officer");
    const s = submitOnboarding({ name: "Test Traders", kind: "Market trader", rcNumber: "RC1" });
    expect(s.ok).toBe(true);
    const id = (s as { id: string }).id;
    expect((await advanceOnboarding(id, "next")).ok).toBe(true);
    expect(useMiddleOfficeStore.getState().onboarding.find((r) => r.id === id)?.status).toBe("KYC verified");
    expect((await advanceOnboarding(id, "Rejected", "")).ok).toBe(false);
    expect((await advanceOnboarding(id, "next")).ok).toBe(true);
    expect((await advanceOnboarding(id, "next")).ok).toBe(false);
    expect(eventNames()).toEqual(expect.arrayContaining(["middle-office.onboarding.submitted", "middle-office.onboarding.kyc-verified", "middle-office.onboarding.approved"]));
    expect(auditActions()).toContain("Onboarding approved");
  });
});
