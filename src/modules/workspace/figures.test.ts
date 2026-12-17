import { describe, expect, it } from "vitest";
import { DEMO_NOW, createSeed } from "@/lib/data/seed";
import { roles } from "@/lib/rbac/roles";
import type { Application } from "@/lib/data/types";
import { openStages } from "@/modules/origination/logic";
import { applicationFigures, applicationTiles, monitoringInput, monitoringTiles, openRequestCount, stageDefinitions, stageGroups, stageOrder, type DashboardKind } from "./figures";

const seed = createSeed();
const nowMs = DEMO_NOW.getTime();
const DUE_SOON_DAYS = 2;

function scopeFor(roleId: string, userId: string): Application[] {
  if (roleId === "account-officer" || roleId === "bdm") {
    const rm = new Map(seed.obligors.map((o) => [o.id, o.relationshipManagerId]));
    return seed.applications.filter((a) => a.createdById === userId || rm.get(a.obligorId) === userId);
  }
  return seed.applications;
}

describe("dashboard figures reconcile for every role", () => {
  it("stage groups agree with the origination open stages and every stage is defined", () => {
    expect(stageOrder.filter((s) => stageGroups[s] === "open").sort()).toEqual([...openStages].sort());
    for (const s of stageOrder) expect(stageDefinitions[s].length).toBeGreaterThan(10);
  });

  for (const role of roles) {
    it(`${role.name}: open + post-approval + closed = all; stage counts add up; SLA layers add up`, () => {
      const user = seed.users.find((u) => u.roleId === role.id);
      const apps = scopeFor(role.id, user?.id ?? "none");
      // Pretend half of the open applications wait on this user's decision, to exercise the "with me" layer.
      const awaitingIds = new Set(apps.filter((a) => a.stage === "Approval").map((a) => a.id));
      const f = applicationFigures({ apps, nowMs, dueSoonDays: DUE_SOON_DAYS, ownedStages: ["Draft", "Documents"], awaitingIds });

      expect(f.total).toBe(apps.length);
      expect(f.open + f.postApproval + f.closed).toBe(f.total);
      expect(f.stages.reduce((n, s) => n + s.count, 0)).toBe(f.total);
      expect(f.stages.filter((s) => s.group === "open").reduce((n, s) => n + s.count, 0)).toBe(f.open);
      expect(f.sla.withMe + f.sla.upstream).toBe(f.sla.breaches);
      expect(f.sla.breaches).toBeLessThanOrEqual(f.open);
      expect(f.sla.breaches + f.sla.dueSoon).toBeLessThanOrEqual(f.open);
      // Independent recount of the breaches.
      expect(f.sla.breaches).toBe(apps.filter((a) => openStages.includes(a.stage) && new Date(a.slaDueAt).getTime() < nowMs).length);
    });
  }

  it("application tiles: one Open applications tile, one SLA tile, no duplicates, every tile links to its list", () => {
    const f = applicationFigures({ apps: seed.applications, nowMs, dueSoonDays: DUE_SOON_DAYS, ownedStages: ["Draft", "Documents"], awaitingIds: new Set() });
    for (const kind of ["front", "approver", "credit-admin"] as DashboardKind[]) {
      for (const scope of ["created", "all"] as const) {
        const tiles = applicationTiles(f, { kind, awaiting: 3, awaitingOverdue: 1, scope });
        expect(tiles.filter((t) => t.label === "Open applications")).toHaveLength(1);
        expect(tiles.filter((t) => t.label === "SLA breaches")).toHaveLength(1);
        expect(new Set(tiles.map((t) => t.id)).size).toBe(tiles.length);
        expect(tiles.some((t) => /request/i.test(t.label))).toBe(false);
        for (const t of tiles) expect(t.href.startsWith("/")).toBe(true);
        expect(tiles.find((t) => t.id === "open")!.value).toBe(f.open);
        expect(tiles.find((t) => t.id === "sla")!.hint).toContain(`${f.sla.withMe} with me`);
      }
    }
  });

  it("Pending and In progress Operations requests are one open figure", () => {
    expect(openRequestCount([{ status: "Pending" }, { status: "In progress" }, { status: "Approved" }, { status: "Rejected" }])).toBe(2);
  });

  it("loan review flash points reconcile and every tile links to a list", () => {
    const facilities = seed.facilities.map((f) => ({ id: f.id, status: f.status, dpd: f.dpd }));
    const active = facilities.filter((f) => f.status === "Active" || f.status === "Restructured");
    const m = monitoringInput({
      facilities,
      covenants: [
        { id: "C1", facilityId: active[0]!.id, kind: "Turnover / domiciliation", status: "Breached" },
        { id: "C2", facilityId: active[0]!.id, kind: "Financial", status: "Breached" },
        { id: "C3", facilityId: active[1]!.id, kind: "Financial", status: "Compliant" },
      ],
      exceptions: [{ status: "Raised" }, { status: "Escalated" }, { status: "Resolved" }],
      notes: { [active[1]!.id]: [{ at: DEMO_NOW.toISOString() }] },
      tests: { C3: { status: "Breached", at: DEMO_NOW.toISOString() } },
      collateral: [{ perfection: "Documentation", facilityIds: [active[2]!.id] }, { perfection: "Perfected", insuranceExpiry: "2020-01-01", facilityIds: [active[3]!.id] }, { perfection: "Perfected", facilityIds: [active[4]!.id] }],
      nowMs,
      realNowMs: nowMs,
    });
    expect(m.covenantBreaches).toBe(2); // C1 and C2 share a facility; C3 is overridden to Breached by a recorded test
    expect(m.turnoverBreaches).toBe(1);
    expect(m.turnoverBreaches).toBeLessThanOrEqual(m.covenantBreaches);
    expect(m.reviewedToday).toBe(1);
    expect(m.openExceptions).toBe(2);
    expect(m.escalated).toBe(1);
    expect(m.awaitingPerfectionOrInsurance).toBe(2);
    expect(m.pastDue).toBe(active.filter((f) => f.dpd > 0).length);
    const tiles = monitoringTiles(m);
    expect(tiles).toHaveLength(6);
    expect(tiles.some((t) => /application|approval|request|task/i.test(t.label))).toBe(false);
    for (const t of tiles) expect(t.href.startsWith("/")).toBe(true);
  });
});
