import { describe, expect, it } from "vitest";
import { rerouteCheck } from "./reroute";

const ok = { stage: "Analysis", createdById: "U1", newOwnerId: "U2", reason: "Officer on leave", roleId: "it-support", allowedRoles: ["it-support"], allowedStages: ["Draft", "Analysis"], minReason: 10 };

describe("application reroute check", () => {
  it("allows a permitted reroute", () => expect(rerouteCheck(ok)).toBeNull());
  it("rejects role, stage, same owner and missing reason", () => {
    expect(rerouteCheck({ ...ok, roleId: "bdm" })).toMatch(/role/);
    expect(rerouteCheck({ ...ok, stage: "Approved" })).toMatch(/cannot be rerouted/);
    expect(rerouteCheck({ ...ok, newOwnerId: "U1" })).toMatch(/different/);
    expect(rerouteCheck({ ...ok, reason: "x" })).toMatch(/reason/);
  });
});
