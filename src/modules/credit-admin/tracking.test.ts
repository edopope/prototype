import { describe, expect, it } from "vitest";
import { isInForce, pendingItemCount, trackingState } from "./tracking";

const now = new Date("2026-12-15T10:00:00Z");
const day = (n: number) => new Date(now.getTime() + n * 86_400_000).toISOString();
const base = { agreedAtApproval: true, approvalRef: undefined as string | undefined, clearedAt: undefined as string | undefined, declinedAt: undefined as string | undefined };

describe("deferral / waiver tracking", () => {
  it("is pending until an approval reference exists or it was agreed at approval", () => {
    expect(trackingState({ ...base, agreedAtApproval: false, expiryDate: day(30) }, now, 7)).toBe("Pending");
    expect(trackingState({ ...base, agreedAtApproval: false, approvalRef: "MCC/1", expiryDate: day(30) }, now, 7)).toBe("In force");
  });
  it("flags expiring soon at the threshold and expired after the date", () => {
    expect(trackingState({ ...base, expiryDate: day(7) }, now, 7)).toBe("Expiring soon");
    expect(trackingState({ ...base, expiryDate: day(8) }, now, 7)).toBe("In force");
    expect(trackingState({ ...base, expiryDate: day(-1) }, now, 7)).toBe("Expired");
  });
  it("cleared and declined are terminal", () => {
    expect(trackingState({ ...base, expiryDate: day(-5), clearedAt: day(-2) }, now, 7)).toBe("Cleared");
    expect(trackingState({ ...base, declinedAt: day(-1) }, now, 7)).toBe("Declined");
    expect(isInForce("Expiring soon")).toBe(true);
    expect(isInForce("Expired")).toBe(false);
  });
  it("does not count a waived condition as pending", () => {
    const conds = [{ id: "A", status: "pending" }, { id: "B", status: "pending" }];
    expect(pendingItemCount(conds, [{ conditionId: "A", state: "In force" }])).toBe(1);
    expect(pendingItemCount(conds, [{ conditionId: "A", state: "Expired" }])).toBe(2);
  });
});
