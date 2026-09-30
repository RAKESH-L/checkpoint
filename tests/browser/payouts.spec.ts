import { test, expect } from "@playwright/test";
test("financial workspaces require authentication and payout callbacks fail closed", async ({
  page,
  request,
}) => {
  for (const path of ["/creator/payouts", "/admin/payouts"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
  }
  for (const path of [
    "/api/payouts/cashfree/webhook",
    "/api/payouts/cashfree/refunds",
  ]) {
    const response = await request.post(path, {
      data: { type: "TRANSFER_ACKNOWLEDGED", amount: 1000000 },
    });
    expect([401, 503]).toContain(response.status());
    expect(await response.text()).not.toMatch(
      /client.secret|service.role|bank_account_number/i,
    );
  }
});
