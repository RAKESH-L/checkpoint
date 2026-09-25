import { test, expect } from "@playwright/test";
const next = "/notes/preview-test?checkout=1";
test("new customer can reach signup, validate confirmation and retain checkout intent", async ({
  page,
}, info) => {
  await page.goto("/login?next=" + encodeURIComponent(next));
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "Create Account", exact: true }).click();
  await expect(page).toHaveURL(/signup\?next=/);
  await page.getByLabel("Name", { exact: true }).fill("New Customer");
  await page.getByLabel("Email address").fill("customer@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("a long unique passphrase");
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("a different long phrase");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("do not match");
  await page.screenshot({
    path: info.outputPath("signup.png"),
    fullPage: true,
    animations: "disabled",
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("a long unique passphrase");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Check your email");
  await expect(page.locator('input[name="next"]')).toHaveValue(next);
  await page.getByRole("link", { name: "Back to Sign In" }).click();
  await page.getByLabel("Email address").fill("customer@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("a long unique passphrase");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/notes\/preview-test\?checkout=1/);
  await expect(page.getByRole("dialog")).toBeVisible();
});
test("forgot and reset forms render, validate and preserve continuation", async ({
  page,
}) => {
  await page.goto("/login?next=" + encodeURIComponent(next));
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await page.getByLabel("Email address").fill("customer@example.test");
  await page.getByRole("button", { name: "Send reset instructions" }).click();
  await expect(page.getByRole("status")).toContainText("If an account exists");
  await page.goto("/reset-password?next=" + encodeURIComponent(next));
  await page
    .getByLabel("New password", { exact: true })
    .fill("a long unique passphrase");
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("a different long phrase");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByRole("alert")).toContainText("do not match");
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("a long unique passphrase");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByRole("status")).toContainText("updated");
  await expect(
    page.getByRole("link", { name: "Continue", exact: true }),
  ).toHaveAttribute("href", next);
});
test("Google boundary stub resumes checkout without external Google or Cashfree", async ({
  page,
}) => {
  let external = 0;
  await page.route(
    /https:\/\/(accounts\.google\.com|.*cashfree\.com)/,
    async (route) => {
      external++;
      await route.abort();
    },
  );
  await page.goto("/login?google=1&next=" + encodeURIComponent(next));
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(external).toBe(0);
});

test("signed-in customer sees library and can sign out without admin navigation", async ({
  page,
}) => {
  await page.goto("/account");
  await expect(page.getByRole("link", { name: "My Library" })).toBeVisible();
  await expect(page.getByRole("link", { name: /admin/i })).toHaveCount(0);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
});
