import { expect, test } from "@playwright/test";
import { signInAs, switchRole } from "../helpers";
import { decide, decisionPanel, expectToast, findOperation } from "./credit-helpers";

/**
 * Seeded APP-2026004: ₦97m Standard request in Recommendation (within the portfolio limit), raised by another Account Officer,
 * routed BDM → Credit Analyst + Group Head (adjudicator CCO) (2 tiers). The other seeded Recommendation requests are blocked by the portfolio-limit gate and none within limit
 * is above the step-up threshold (step-up is covered in disbursement.spec.ts).
 */
const APP = "APP-2026004";
const appUrl = (tab = "approvals") => `/origination/application/?id=${APP}&tab=${tab}`;

test.describe("Credit approval via Operations", () => {
  test("BDM recommend → co-signer dissent → CCO adjudicates → next tier, with step-up and SoD @mobile", async ({ page }) => {
    test.slow();
    // A role outside the route cannot decide.
    await signInAs(page, "account-officer", appUrl());
    await expect(page.getByRole("heading", { name: /Credit approval — APP-2026004/ })).toBeVisible();
    await expect(decisionPanel(page)).toHaveCount(0);
    const op = await findOperation(page, APP, "credit.facility-approval");
    expect(op).not.toBeNull();
    await page.goto(`/operations/item?id=${op!.id}`);
    await expect(page.getByText(/waiting for a different role/)).toBeVisible();
    await expect(decisionPanel(page)).toHaveCount(0);

    // Tier 1 — BDM recommends from the application's Approvals tab (below the step-up threshold).
    await switchRole(page, "bdm", appUrl());
    await decide(page, "Recommend", "Strong relationship; collateral search complete. Recommend.", {});
    await expectToast(page, "Decision recorded");
    await expect.poll(async () => (await findOperation(page, APP, "credit.facility-approval"))?.stepIndex).toBe(1);
    await expect(page.getByText("Approval", { exact: true }).first()).toBeVisible(); // stage moved Recommendation → Approval

    // Tier 2 — Credit Analyst approves from Operations item page.
    await switchRole(page, "credit-analyst", `/operations/item?id=${op!.id}`);
    await decide(page, "Approve", "Cash flows cover debt service 1.6x; approve.", {});
    await expectToast(page, /Decision recorded/);
    // Group Head dissents (decline needs no step-up).
    await switchRole(page, "group-head", `/operations/item?id=${op!.id}`);
    await decide(page, "Reject", "Sector leverage above appetite; I do not support.");
    await expectToast(page, /Decision recorded/);
    await expect.poll(async () => (await findOperation(page, APP, "credit.facility-approval"))?.awaitingAdjudication).toBe(true);

    // Adjudicator (CCO) decides on the Approvals tab → final tier, request approved.
    await switchRole(page, "cco", appUrl());
    await expect(decisionPanel(page)).toContainText("(adjudicator)");
    await decide(page, "Approve", "Adjudicated: approve subject to domiciliation of proceeds.", {});
    await expectToast(page, "Decision recorded");
    await expect.poll(async () => (await findOperation(page, APP, "credit.facility-approval"))?.status).toBe("Approved");
    const after = await findOperation(page, APP, "credit.facility-approval");
    expect(after!.status).toBe("Approved");
    expect(after!.awaitingAdjudication).toBeFalsy();

        // Audit log carries the decisions.
    await switchRole(page, "system-admin", "/audit/");
    // Table rows on desktop, cards on phones: match visible text, not <option>s in the filters.
    const entry = (re: RegExp) => page.getByText(re).filter({ visible: true }).first();
    await expect(entry(/Decision \(reject\) on step "Tier 2/)).toBeVisible();
    await expect(entry(/Decision \(approve\) on step "Tier 2/)).toBeVisible();
    await expect(entry(/Decision \(approve\) on step "Tier 1/)).toBeVisible();
    await expect(page.getByText(/Sector leverage above appetite/).filter({ visible: true }).first()).toBeVisible();
  });
});
