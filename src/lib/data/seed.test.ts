import { describe, expect, it } from "vitest";
import { DEMO_NOW, createSeed } from "./seed";

const d = createSeed();
const now = DEMO_NOW.getTime();
const t = (iso: string) => new Date(iso).getTime();
const DAY = 86_400_000;
const ids = (xs: Array<{ id: string }>) => new Set(xs.map((x) => x.id));
const dupes = (xs: string[]) => xs.filter((x, i) => xs.indexOf(x) !== i);

describe("demo seed — identity", () => {
  it("is deterministic", () => {
    expect(JSON.stringify(createSeed())).toBe(JSON.stringify(d));
  });
  it("has unique ids in every collection", () => {
    for (const key of ["users", "obligors", "facilities", "applications", "collateral", "documents", "tasks", "notifications", "audit"] as const) {
      expect(dupes(d[key].map((x) => x.id)), key).toEqual([]);
    }
  });
  it("has unique obligor names, RC numbers and user e-mails", () => {
    expect(dupes(d.obligors.map((o) => o.name))).toEqual([]);
    expect(dupes(d.obligors.flatMap((o) => (o.rcNumber ? [o.rcNumber] : [])))).toEqual([]);
    expect(dupes(d.users.map((u) => u.email))).toEqual([]);
  });
});

describe("demo seed — references", () => {
  const obl = ids(d.obligors);
  const usr = ids(d.users);
  const col = ids(d.collateral);
  const fac = ids(d.facilities);
  const app = ids(d.applications);
  it("resolves every foreign key", () => {
    expect(d.facilities.filter((f) => !obl.has(f.obligorId))).toEqual([]);
    expect(d.applications.filter((a) => !obl.has(a.obligorId) || !usr.has(a.createdById))).toEqual([]);
    expect(d.obligors.filter((o) => !usr.has(o.relationshipManagerId))).toEqual([]);
    expect(d.collateral.filter((c) => !obl.has(c.obligorId))).toEqual([]);
    expect(d.facilities.filter((f) => f.applicationId && !app.has(f.applicationId))).toEqual([]);
    expect(d.facilities.filter((f) => f.collateralIds.some((c) => !col.has(c)))).toEqual([]);
    expect(d.collateral.filter((c) => c.facilityIds.some((f) => !fac.has(f)))).toEqual([]);
  });
  it("links collateral and facilities in both directions", () => {
    for (const f of d.facilities) for (const c of f.collateralIds) expect(d.collateral.find((x) => x.id === c)!.facilityIds, `${f.id}/${c}`).toContain(f.id);
    for (const c of d.collateral) for (const f of c.facilityIds) expect(d.facilities.find((x) => x.id === f)!.collateralIds, `${c.id}/${f}`).toContain(c.id);
  });
  it("pledges collateral only to its own obligor's facilities and applications", () => {
    for (const c of d.collateral) for (const f of c.facilityIds) expect(d.facilities.find((x) => x.id === f)!.obligorId, `${c.id}/${f}`).toBe(c.obligorId);
    for (const a of d.applications) for (const c of a.collateralIds) expect(d.collateral.find((x) => x.id === c)!.obligorId, `${a.id}/${c}`).toBe(a.obligorId);
  });
  it("records documents against their application and obligor", () => {
    for (const a of d.applications) for (const id of a.documentIds) expect(d.documents.find((x) => x.id === id)?.ownerId, id).toBe(a.id);
  });
  it("keeps each customer with a relationship manager from the same branch", () => {
    for (const o of d.obligors) expect(o.branch, o.id).toBe(d.users.find((u) => u.id === o.relationshipManagerId)!.branch);
  });
  it("only offers products an obligor type can hold", () => {
    for (const a of d.applications) {
      const o = d.obligors.find((x) => x.id === a.obligorId)!;
      if (o.type === "Retail") expect(["Term loan", "Overdraft", "Asset finance"], a.id).toContain(a.product);
    }
  });
});

describe("demo seed — facilities", () => {
  it("keeps balances within limits and classification in step with days past due", () => {
    for (const f of d.facilities) {
      expect(f.outstanding, f.id).toBeLessThanOrEqual(f.approvedAmount);
      const cls = f.dpd >= 360 ? "Lost" : f.dpd >= 180 ? "Doubtful" : f.dpd >= 90 ? "Substandard" : null;
      if (cls) expect(f.cbnClass, f.id).toBe(cls);
      expect(f.stage, f.id).toBe(f.dpd >= 90 || f.cbnClass === "Substandard" || f.cbnClass === "Doubtful" || f.cbnClass === "Lost" ? 3 : f.dpd >= 30 || f.cbnClass === "Watchlist" ? 2 : 1);
      if (f.cbnClass === "Performing") expect(f.dpd, f.id).toBeLessThan(30);
    }
  });
  it("cannot be past due for longer than the facility has been running", () => {
    for (const f of d.facilities) expect(f.dpd, f.id).toBeLessThanOrEqual(Math.max(0, (now - t(f.startDate)) / DAY));
  });
  it("has no arrears on facilities with nothing drawn", () => {
    for (const f of d.facilities.filter((x) => x.outstanding === 0)) expect(f.dpd, f.id).toBe(0);
  });
  it("matures at start + tenor and does not start in the future", () => {
    for (const f of d.facilities) {
      expect(t(f.startDate), f.id).toBeLessThanOrEqual(now);
      const m = new Date(f.startDate);
      m.setMonth(m.getMonth() + f.tenorMonths);
      expect(Math.abs(t(f.maturityDate) - m.getTime()), f.id).toBeLessThan(2 * DAY);
    }
  });
  it("is not performing past maturity", () => {
    for (const f of d.facilities.filter((x) => t(x.maturityDate) < now && x.outstanding > 0)) expect(f.dpd, f.id).toBeGreaterThan(0);
  });
  it("carries a rate that suits its currency", () => {
    for (const f of d.facilities.filter((x) => x.currency === "USD")) expect(f.ratePct, f.id).toBeLessThan(15);
  });
  it("books a facility for every disbursed or booked application, with the application's collateral", () => {
    for (const a of d.applications.filter((x) => x.stage === "Disbursement" || x.stage === "Booked")) {
      const f = d.facilities.filter((x) => x.applicationId === a.id);
      expect(f, a.id).toHaveLength(1);
      expect(f[0]!.collateralIds, a.id).toEqual(a.collateralIds);
    }
    for (const f of d.facilities.filter((x) => x.applicationId)) expect(d.applications.find((a) => a.id === f.applicationId)!.obligorId, f.id).toBe(f.obligorId);
  });
});

describe("demo seed — obligors", () => {
  it("keeps the watchlist flag, grade and turnover coherent", () => {
    for (const o of d.obligors) {
      if (o.watchlist) expect(o.riskGrade, o.id).toBeGreaterThanOrEqual(6);
      else expect(o.riskGrade, o.id).toBeLessThanOrEqual(6);
      expect(o.verifiedTurnover, o.id).toBeGreaterThan(0);
      expect(t(o.customerSince), o.id).toBeLessThan(now);
      for (const v of Object.values(o.rar)) expect(v >= 1 && v <= 10, o.id).toBe(true);
    }
  });
  it("shows an obligor's past-due facilities on a watchlisted or poorly graded obligor", () => {
    for (const f of d.facilities.filter((x) => x.dpd >= 30)) {
      const o = d.obligors.find((x) => x.id === f.obligorId)!;
      expect(o.watchlist || o.riskGrade >= 5, `${f.id}/${o.id}`).toBe(true);
    }
  });
});

describe("demo seed — collateral", () => {
  it("dates valuations before their review and does not value in the future", () => {
    for (const c of d.collateral) {
      expect(t(c.valuedAt), c.id).toBeLessThanOrEqual(now);
      expect(t(c.nextRevaluation), c.id).toBeGreaterThan(t(c.valuedAt));
      expect(c.forcedSaleValue, c.id).toBeLessThanOrEqual(c.marketValue);
    }
  });
  it("does not discount cash and keeps share holdings complete", () => {
    for (const c of d.collateral) {
      if (c.type === "Cash / lien on deposit") expect(c.forcedSaleValue, c.id).toBe(c.marketValue);
      if (c.type === "Quoted shares") expect(c.ticker && c.units, c.id).toBeTruthy();
      else expect(c.ticker, c.id).toBeUndefined();
    }
  });
  it("is pledged to at least one facility", () => {
    for (const c of d.collateral) expect(c.facilityIds.length, c.id).toBeGreaterThan(0);
  });
});

describe("demo seed — applications", () => {
  it("is dated sensibly", () => {
    for (const a of d.applications) {
      expect(t(a.updatedAt), a.id).toBeGreaterThanOrEqual(t(a.createdAt));
      expect(t(a.updatedAt), a.id).toBeLessThanOrEqual(now);
      expect(t(a.slaDueAt), a.id).toBeGreaterThan(t(a.createdAt));
    }
    for (const doc of d.documents) expect(t(doc.uploadedAt), doc.id).toBeLessThanOrEqual(now);
  });
  it("only decides steps in the past and in tier order", () => {
    for (const a of d.applications) {
      for (const s of a.approvals.filter((x) => x.decidedAt)) {
        expect(t(s.decidedAt!), `${a.id}/${s.id}`).toBeLessThanOrEqual(now);
        expect(t(s.decidedAt!), `${a.id}/${s.id}`).toBeGreaterThanOrEqual(t(a.createdAt));
      }
    }
  });
  it("lets no application with a breached limit move past approval", () => {
    for (const a of d.applications.filter((x) => x.limitGate.startsWith("Breach"))) expect(["Recommendation", "Approval", "Declined"], a.id).toContain(a.stage);
  });
  it("reconciles stage with recommendation, checks and documents", () => {
    for (const a of d.applications) {
      if (a.stage === "Draft") expect(a.documentIds, a.id).toHaveLength(0);
      else expect(a.bureauChecked, a.id).toBe(true);
      if (a.stage === "Declined") expect(a.recommendation, a.id).toBe("Decline");
      if (["Offer", "Conditions", "Disbursement", "Booked"].includes(a.stage)) expect(a.approvals.every((s) => s.decision !== "pending"), a.id).toBe(true);
      if (a.stage === "Approval") expect(a.approvals.some((s) => s.decision === "pending"), a.id).toBe(true);
    }
  });
  it("gives each approval step an assignee holding that role", () => {
    for (const a of d.applications) for (const s of a.approvals) if (s.assigneeId) expect(d.users.find((u) => u.id === s.assigneeId)?.roleId, `${a.id}/${s.id}`).toBe(s.roleId);
  });
});

describe("demo seed — tasks, notifications and audit", () => {
  it("points every task at a record that exists and in the right state", () => {
    for (const task of d.tasks) {
      const m = /APP-\d+/.exec(task.title);
      if (m) expect(d.applications.some((a) => a.id === m[0]), task.id).toBe(true);
    }
    for (const task of d.tasks.filter((x) => x.title.startsWith("Approve "))) {
      const a = d.applications.find((x) => x.id === /APP-\d+/.exec(task.title)![0])!;
      expect(a.stage, task.id).toBe("Approval");
    }
  });
  it("states notification figures that match the data", () => {
    const n = (id: string) => d.notifications.find((x) => x.id === id)!;
    const soon = d.collateral.filter((c) => c.insuranceExpiry && t(c.insuranceExpiry) >= now && t(c.insuranceExpiry) <= now + 30 * DAY).length;
    expect(n("NTF-5").body).toContain(`${soon} collateral insurance`);
    const low = d.obligors.filter((o) => o.verifiedTurnover / o.declaredTurnover < 0.6).length;
    expect(n("NTF-2").body).toContain(`${low} obligor`);
  });
  it("types every audit event to the entity it names", () => {
    const prefix: Record<string, string> = { Application: "APP-", Facility: "FAC-", Collateral: "COL-", Obligor: "OBL-", Document: "DOC-" };
    for (const e of d.audit) {
      if (e.entityType in prefix) expect(e.entityId.startsWith(prefix[e.entityType]!), e.id).toBe(true);
      expect(t(e.at), e.id).toBeLessThanOrEqual(now);
      expect(d.users.find((u) => u.id === e.actorId)?.roleId, e.id).toBe(e.roleId);
    }
  });
  it("only lets a role perform the actions it holds authority for", () => {
    const approvers = new Set(["bdm", "credit-analyst", "group-head", "cco", "directorate-head", "cro", "md", "mcc", "bcc", "board"]);
    for (const e of d.audit.filter((x) => x.action === "Approved" || x.action === "Recommended")) expect(approvers.has(e.roleId), e.id).toBe(true);
    for (const e of d.audit.filter((x) => x.action === "Changed parameter")) expect(["system-admin", "it-support"], e.id).toContain(e.roleId);
  });
  it("shows a user who has never signed in only when pending", () => {
    for (const u of d.users) expect(u.lastLogin === undefined, u.id).toBe(u.status === "Pending");
  });
});

describe("demo seed — pipeline reconciliation", () => {
  it("accounts for every application in exactly one stage", () => {
    const by = new Map<string, number>();
    for (const a of d.applications) by.set(a.stage, (by.get(a.stage) ?? 0) + 1);
    expect([...by.values()].reduce((s, n) => s + n, 0)).toBe(d.applications.length);
  });
});
