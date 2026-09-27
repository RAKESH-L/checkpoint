import { test, expect } from "@playwright/test";
import { pdfFixture } from "./pdf-fixture";
test("creator application captures expertise without financial fields", async ({
  page,
}) => {
  await page.goto("/creator-profile-test");
  await page.getByLabel("Display name").fill("Test Tutor");
  await page
    .getByLabel("Short bio")
    .fill("Practical handwritten notes for Java interviews.");
  await page.getByLabel("Expertise and topics").fill("Java, Spring Boot");
  await expect(page.getByLabel(/bank|kyc/i)).toHaveCount(0);
  await page.getByRole("button", { name: "Submit application" }).click();
  await expect(page.getByRole("status")).toContainText("submitted");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});
test("admin creator review requires a decision and shows successful feedback", async ({
  page,
}) => {
  await page.goto("/creator-review-test");
  await page.getByLabel("Review decision").selectOption("approved");
  await page.getByRole("button", { name: "Save decision" }).click();
  await expect(page.getByRole("status")).toHaveText("Creator status updated.");
});
test("creator upload hides publication controls and submits for review", async ({
  page,
}) => {
  await page.goto("/creator-upload-test");
  await expect(
    page.getByRole("checkbox", { name: /Published|Featured|Popular/ }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Submit for review" }),
  ).toBeVisible();
  await page
    .getByLabel("Title", { exact: true })
    .fill("Creator interview notes");
  await page
    .getByRole("combobox", { name: "Category", exact: true })
    .selectOption({ label: "Java" });
  await page.getByLabel(/^Private PDF/).setInputFiles({
    name: "notes.pdf",
    mimeType: "application/pdf",
    buffer: pdfFixture(6),
  });
  await expect(page.getByText("6 pages detected")).toBeVisible();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByRole("status")).toContainText("Submitted for review");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});
test("approved creator attribution appears on note cards", async ({ page }) => {
  await page.goto("/creator-card-test");
  await expect(
    page.getByText("By Test Creator", { exact: true }),
  ).toBeVisible();
});

test("creator application and review forms fit tablet width", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "Tablet coverage uses the desktop browser",
  );
  await page.setViewportSize({ width: 768, height: 1024 });
  for (const route of [
    "/creator-profile-test",
    "/creator-review-test",
    "/creator-upload-test",
  ]) {
    await page.goto(route);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await page.screenshot({
      path: info.outputPath(route.slice(1) + "-tablet.png"),
      fullPage: true,
      animations: "disabled",
    });
  }
});
