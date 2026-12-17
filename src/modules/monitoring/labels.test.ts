import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { navLabel, roleById } from "@/lib/rbac/roles";
import { navigation } from "@/lib/nav";

const read = (p: string) => readFileSync(p, "utf8");

describe("review labels", () => {
  it("covenant tracker says Past due and the window is a business rule defaulting to 10 days", () => {
    const page = read("src/modules/monitoring/pages/covenants-page.tsx");
    expect(page).toContain("Past due ≤");
    expect(page).not.toContain("Test due");
    expect(read("src/modules/monitoring/platform.ts")).toMatch(/monitoring\.covenant\.dueSoonDays[^\n]*default: 10/);
  });
  it("module default label is Active Facility Management; loan review officer keeps Loan review", () => {
    const m = navigation.flatMap((g) => g.items).find((n) => n.module === "monitoring");
    expect(m?.label).toBe("Active Facility Management");
    expect(navLabel(roleById["loan-review-officer"], "monitoring", m!.label)).toBe("Loan review");
  });
  it("CRO and Head of Risk hold neither connectors nor audit by default", () => {
    for (const id of ["cro", "head-of-risk"] as const) {
      expect(roleById[id].modules.connectors).toBeUndefined();
      expect(roleById[id].modules.audit).toBeUndefined();
    }
  });
});
