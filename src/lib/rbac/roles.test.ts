import { describe, expect, it } from "vitest";
import { allNavItems } from "../nav";
import { navLabel, navPages, navVisible, roleById, roles, type ModuleKey, type RoleId } from "./roles";

const menu = (id: RoleId) => allNavItems.filter((i) => navVisible(roleById[id], i.module)).map((i) => i.module);
const tabs = (id: RoleId, module: ModuleKey) => navPages(roleById[id], allNavItems.find((i) => i.module === module)!.pages)!.map((p) => p.href);

/** Prototype review of 15 Dec 2026, Section 4 (P1 rows): what each profile must not see. */
const mustNotSee: Array<[RoleId, ModuleKey[]]> = [
  ["account-officer", ["collateral", "credit-admin", "disbursement", "operations", "admin", "connectors"]],
  ["bdm", ["collateral", "credit-admin", "disbursement", "operations", "admin"]],
  ["group-head", ["offer-letters", "disbursement", "collateral", "operations", "admin"]],
  ["directorate-head", ["disbursement", "collateral", "offer-letters", "operations"]],
  ["cco", ["offer-letters", "credit-admin", "disbursement", "collateral", "ifrs9", "market-risk", "operational-risk", "enterprise-risk", "operations"]],
  ["cro", ["offer-letters", "credit-admin", "disbursement", "admin", "connectors", "audit", "operations"]],
  ["md", ["offer-letters", "credit-admin", "disbursement", "admin", "operations"]],
  ["mcc", ["credit-analysis", "portfolio", "collateral", "disbursement", "offer-letters"]],
  ["credit-analyst", ["offer-letters", "credit-admin", "collateral", "monitoring", "disbursement", "operations"]],
  ["credit-admin-officer", ["offer-letters", "monitoring", "collateral", "operations"]],
  ["loan-review-officer", ["credit-admin", "collateral", "disbursement", "operations"]],
  ["disbursement-maker", ["origination", "credit-admin", "operations"]],
  ["disbursement-checker", ["origination", "credit-admin", "operations"]],
];

describe("role menus follow the role", () => {
  it.each(mustNotSee)("%s does not see back-end or unrelated modules", (id, hidden) => {
    const shown = menu(id);
    for (const m of hidden) expect(shown, `${id} should not see ${m}`).not.toContain(m);
  });

  it("gives the credit analyst four menu entries: dashboard, tasks, loan workflow, 360 RAR", () => {
    expect(menu("credit-analyst").sort()).toEqual(["credit-analysis", "dashboard", "inbox", "origination", "settings"].sort());
    expect(navLabel(roleById["credit-analyst"], "origination", "Loan origination")).toBe("Loan workflow");
  });

  it("shows the Operations back end to administrators only", () => {
    for (const r of roles) expect(menu(r.id).includes("operations"), r.id).toBe(r.id === "system-admin" || r.id === "it-support");
  });

  it("lets only originating roles see 'New application' and 'My applications'", () => {
    for (const id of ["credit-analyst", "group-head", "cco", "cro", "md", "mcc", "bcc", "board"] as RoleId[]) {
      expect(tabs(id, "origination"), id).not.toContain("/origination/new");
      expect(tabs(id, "origination"), id).not.toContain("/origination?scope=created");
    }
    expect(tabs("account-officer", "origination")).toContain("/origination/new");
  });

  it("separates collateral, middle office and legal", () => {
    expect(tabs("collateral-officer", "collateral")).not.toContain("/collateral/legal");
    // COL-2: legal review and valuation verification moved out of the Collateral module menu.
    expect(tabs("collateral-officer", "collateral")).toEqual(expect.arrayContaining(["/collateral", "/collateral/insurance", "/collateral/coverage", "/collateral/shares"]));
    expect(tabs("legal-officer", "collateral")).not.toContain("/collateral/verification");
    // Middle office is its own module; the collateral menu is hidden from it so the menu has one entry of that name.
    expect(menu("middle-office-officer")).toContain("middle-office");
    expect(menu("middle-office-officer")).not.toContain("collateral");
    // Front office sees only where their application sits, not the middle office function (review AO-2 / AO-3).
    for (const id of ["account-officer", "bdm", "collateral-officer"] as const) expect(navLabel(roleById[id], "middle-office", "Middle office"), id).toBe("Application gates");
    expect(navLabel(roleById["middle-office-officer"], "middle-office", "Middle office")).toBe("Middle office");
    expect(tabs("cro", "collateral")).not.toContain("/collateral/legal");
  });

  it("uses the lifecycle label for loan review outside the review desk", () => {
    expect(navLabel(roleById.cro, "monitoring", "Loan review & monitoring")).toBe("Active facility management");
    expect(navLabel(roleById["loan-review-officer"], "monitoring", "Loan review & monitoring")).toBe("Loan review");
  });

  it("keeps approvers able to sign: hidden menu entries do not remove access", () => {
    for (const id of ["group-head", "cco", "directorate-head", "cro", "md", "mcc", "bcc", "board", "credit-analyst"] as RoleId[]) expect(roleById[id].modules.origination, id).toBe("edit");
  });
});
