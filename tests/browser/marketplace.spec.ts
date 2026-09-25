import { test, expect } from "@playwright/test";
test("public navigation, published note, purchase dialog and private admin", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Big ambitions/ }),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("homepage.png"),
    fullPage: true,
    animations: "disabled",
    scale: "css",
  });
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  if (testInfo.project.name === "mobile") {
    await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
    await expect(page.getByRole("contentinfo")).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath("footer.png"),
      scale: "css",
    });
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  if (testInfo.project.name === "mobile") {
    await page.getByRole("button", { name: "Open navigation" }).click();
    await page
      .getByRole("navigation", { name: "Mobile navigation" })
      .getByRole("link", { name: "Explore Notes" })
      .click();
  } else
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: "Explore Notes" })
      .click();
  const firstNote = page.getByRole("article").first();
  await expect(firstNote.getByRole("heading")).toBeVisible();
  const noteTitle = await firstNote.getByRole("heading").innerText();
  const notePrice = await firstNote.locator("[data-current-price]").innerText();
  await firstNote.getByRole("link", { name: "View Details" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(noteTitle);
  await expect(page.getByText(notePrice, { exact: true })).toBeVisible();
  const buy = page.getByRole("link", { name: /Buy Now/i });
  if (await buy.isVisible()) {
    await buy.click();
    await expect(page).toHaveURL(/\/login\?next=/);
  } else {
    const comingSoon = page.getByRole("button", {
      name: /Purchase.*Coming Soon/,
    });
    await comingSoon.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).not.toBeVisible();
    await expect(comingSoon).toBeFocused();
  }
  await page.goto("/notes?q=unfindable-topic-987");
  await expect(
    page.getByRole("heading", { name: "No notes match just yet." }),
  ).toBeVisible();
  if (testInfo.project.name === "mobile") {
    await page.getByRole("button", { name: "Filters & sort" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Clear filters" })
      .click();
  } else
    await page
      .getByRole("button", { name: "Clear filters", exact: true })
      .first()
      .click();
  await expect(
    page.getByRole("heading", { name: noteTitle, exact: true }),
  ).toBeVisible();
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
  await page.goto("/notes/nonexistent-987654321");
  await expect(
    page.getByRole("heading", { name: "This page isn’t on the shelf." }),
  ).toBeVisible();
});
