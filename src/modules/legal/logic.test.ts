import { describe, expect, it } from "vitest";
import type { Collateral, DocumentRecord } from "@/lib/data/types";
import { roleById } from "@/lib/rbac/roles";
import { canActLegal, collateralDocumentsToVerify, documentsToReview, executedAwaitingHardCopy, expiredValuations, gateBlocked, searchQueue } from "./logic";

const doc = (id: string, over: Partial<DocumentRecord> = {}): DocumentRecord => ({ id, ownerType: "application", ownerId: "APP-1", name: id, kind: "KYC", sizeKb: 1, version: 1, uploadedById: "U", uploadedAt: "2026-01-01", status: "Uploaded", ...over });

describe("legal queues", () => {
  it("document review excludes verified, rejected and collateral documents", () => {
    const r = documentsToReview([doc("a"), doc("b", { status: "Verified" }), doc("c", { status: "Rejected" }), doc("d", { ownerType: "collateral" })]);
    expect(r.map((d) => d.id)).toEqual(["a"]);
  });
  it("collateral documents queue holds only open collateral documents", () => {
    const r = collateralDocumentsToVerify([doc("a"), doc("d", { ownerType: "collateral" }), doc("e", { ownerType: "collateral", status: "Verified" })]);
    expect(r.map((d) => d.id)).toEqual(["d"]);
  });
  it("hard-copy queue lists verified executed documents not yet checked", () => {
    const docs = [doc("a", { kind: "Offer letter", status: "Verified" }), doc("b", { kind: "Offer letter", status: "Verified" }), doc("c", { kind: "KYC", status: "Verified" }), doc("d", { kind: "Offer letter" })];
    expect(executedAwaitingHardCopy(docs, ["Offer letter"], { b: { by: "x" } }).map((d) => d.id)).toEqual(["a"]);
  });
  it("expired valuations are those past their revaluation date, oldest first", () => {
    const c = (id: string, d: string) => ({ id, nextRevaluation: d }) as Collateral;
    const r = expiredValuations([c("x", "2026-12-01"), c("y", "2027-01-01"), c("z", "2026-06-01")], new Date("2026-12-15"));
    expect(r.map((x) => x.id)).toEqual(["z", "x"]);
  });
  it("search queue drops clean searches", () => {
    expect(searchQueue([{ legalRecord: { searchStatus: "Clean" } }, { legalRecord: { searchStatus: "Requested" } }])).toHaveLength(1);
  });
  it("gate is blocked until every executed document has a hard-copy check", () => {
    const docs = [doc("a", { kind: "Offer letter", ownerId: "APP-9" })];
    expect(gateBlocked({ id: "FAC-1", applicationId: "APP-9" }, docs, ["Offer letter"], {})).toBe(true);
    expect(gateBlocked({ id: "FAC-1", applicationId: "APP-9" }, docs, ["Offer letter"], { a: {} })).toBe(false);
  });
  it("only the legal officer holds legal: edit", () => {
    expect(canActLegal(roleById["legal-officer"].modules.legal)).toBe(true);
    expect(canActLegal(roleById["credit-admin-officer"].modules.legal)).toBe(false);
  });
});
