import { test, expect } from "@playwright/test";
test("creator and moderation workspaces reject anonymous visitors", async ({
  page,
}) => {
  for (const route of [
    "/creator",
    "/creator/notes",
    "/creator/notes/new",
    "/creator/profile",
    "/admin/creators",
    "/admin/note-reviews",
  ]) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/login/);
  }
  await page.goto("/become-a-creator");
  await expect(
    page.getByRole("link", { name: "Sign in to apply" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Submit application" }),
  ).toHaveCount(0);
});
