import { test, expect } from "@playwright/test";
test("public auth pages preserve checkout destination and protect recovery", async ({
  page,
}, info) => {
  const next = "/notes/python-coding-intermediate?checkout=1";
  await page.goto("/login?next=" + encodeURIComponent(next));
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Create Account", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Make your next move" }),
  ).toBeVisible();
  await expect(page.locator('input[name="next"]')).toHaveValue(next);
  await page.screenshot({
    path: info.outputPath("customer-signup.png"),
    fullPage: true,
    animations: "disabled",
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.getByRole("link", { name: "Back to Sign In" }).click();
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(
    page.getByRole("button", { name: "Send reset instructions" }),
  ).toBeVisible();
  await page.goto("/reset-password?next=" + encodeURIComponent(next));
  await expect(
    page.getByRole("link", { name: "Request a reset link" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Update password" }),
  ).toHaveCount(0);
});
