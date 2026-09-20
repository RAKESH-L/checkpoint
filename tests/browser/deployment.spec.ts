import { test, expect } from "@playwright/test";

test("categories, feedback UI and animated learning section", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("#why-handwritten")).toBeVisible();
  await page.getByRole("button", { name: /Connect the dots/ }).click();
  await expect(
    page.getByRole("button", { name: /Connect the dots/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("form", { name: "Share feedback" }),
  ).toBeVisible();
  await page
    .getByRole("form", { name: "Share feedback" })
    .locator("label")
    .filter({ has: page.getByRole("radio", { name: "Improve the website" }) })
    .click();
  await expect(
    page.getByRole("radio", { name: "Improve the website" }),
  ).toBeChecked();
  await expect(page.getByLabel("What could we make better?")).toBeVisible();
  await page
    .getByRole("form", { name: "Share feedback" })
    .locator("label")
    .filter({ has: page.getByRole("radio", { name: "Something else" }) })
    .click();
  await expect(
    page.getByRole("radio", { name: "Something else" }),
  ).toBeChecked();
  await expect(page.getByLabel("Tell us about your idea")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.goto("/categories");
  await expect(
    page.getByRole("heading", { name: "A clearer view of your next topic." }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Categories are temporarily unavailable.",
    }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Spring Boot", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: /Spring Boot/ }).click();
  await expect(
    page.getByRole("heading", {
      name: "Spring Boot interview notes",
      exact: true,
    }),
  ).toBeVisible();
  await page.goto("/login");
  await expect(page.getByLabel("Email address")).toBeVisible();
  await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
});
