import { test, expect } from "@playwright/test";
test("Production policy is labelled accurately without exposing configuration", async ({
  page,
}) => {
  await page.goto("/admin-payouts-test?production");
  await expect(
    page.getByRole("heading", { name: "Production policy" }),
  ).toBeVisible();
  await expect(page.getByText("Sandbox policy", { exact: true })).toHaveCount(
    0,
  );
  await expect(page.locator("body")).not.toContainText("CLIENT_SECRET");
});
test("payout methods have separate terms, explicit acceptance and pending Easy Split", async ({
  page,
}, info) => {
  await page.goto("/creator-payouts-test");
  const easy = page.locator("section").filter({
    has: page.getByRole("heading", {
      name: "Cashfree Easy Split",
      exact: true,
    }),
  });
  await expect(
    easy.getByText("Integration pending / not yet active"),
  ).toBeVisible();
  await easy.getByRole("button", { name: "Save preference" }).click();
  await expect(easy.getByRole("status")).toBeEmpty();
  await easy.locator("summary").click();
  await expect(easy.getByText(/does not activate payouts/)).toBeVisible();
  await easy.getByRole("checkbox").check();
  await easy.getByRole("button", { name: "Save preference" }).click();
  await expect(easy.getByRole("status")).toContainText("easy_split");
  await expect(
    page.getByRole("button", { name: "Submit beneficiary" }),
  ).toBeDisabled();
  await expect(page.getByLabel(/payout amount|commission/i)).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.screenshot({
    path: `test-results/payout-methods-${info.project.name}.png`,
    fullPage: true,
  });
});
test("beneficiary submission uses masked input and shows safe feedback", async ({
  page,
}) => {
  await page.goto("/creator-payouts-test?enabled");
  await page.getByLabel("Account holder name").fill("Fixture Person");
  await page.getByLabel("Bank account number").fill("000011112222");
  await expect(page.getByLabel("Bank account number")).toHaveAttribute(
    "type",
    "password",
  );
  await page.getByLabel("IFSC", { exact: true }).fill("TEST0000001");
  await page.getByRole("button", { name: "Submit beneficiary" }).click();
  await expect(
    page.getByText("Beneficiary submitted.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Check verification" }).click();
  await expect(
    page.getByText("Verification status refreshed.", { exact: true }),
  ).toBeVisible();
});
test("admin policy starts unset and does not offer arbitrary payout amounts", async ({
  page,
}) => {
  await page.goto("/admin-payouts-test");
  await expect(page.getByLabel(/Platform commission/)).toHaveValue("");
  await expect(page.getByLabel(/Platform commission/)).toBeDisabled();
  await expect(
    page.getByRole("radio", { name: "Fixed amount" }),
  ).not.toBeChecked();
  await expect(
    page.getByRole("radio", { name: "Percentage", exact: true }),
  ).not.toBeChecked();
  await expect(page.getByLabel(/Hold duration/)).toHaveValue("");
  await expect(page.getByLabel(/payout amount|beneficiary/i)).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});

test("admin chooses rupees or normal percentages with an explicit summary", async ({
  page,
}) => {
  await page.goto("/admin-payouts-test");
  await page.getByRole("radio", { name: "Fixed amount" }).check();
  await page.getByLabel("Platform commission amount (₹)").fill("1.50");
  await expect(page.getByText(/Proposed policy:/)).toContainText(
    "Fixed ₹1.5 per sale",
  );
  await page.getByRole("button", { name: "Save policy" }).click();
  await expect(page.getByRole("status")).toContainText("Policy saved");
  await page.getByRole("radio", { name: "Percentage", exact: true }).check();
  await expect(page.getByLabel("Platform commission (%)")).toHaveValue("");
  await page.getByLabel("Platform commission (%)").fill("12.5");
  await expect(page.getByText(/Proposed policy:/)).toContainText(
    "Creator receives 87.5%",
  );
});
