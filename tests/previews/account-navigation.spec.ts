import { test, expect } from "@playwright/test";

const states = [
  ["visitor", "Become a creator", "/become-a-creator"],
  ["user", "Become a creator", "/become-a-creator"],
  ["pending", "Creator application", "/become-a-creator"],
  ["rejected", "Creator application", "/become-a-creator"],
  ["approved", "Creator workspace", "/creator"],
  ["suspended", "Creator application", "/become-a-creator"],
  ["admin", "Admin workspace", "/admin"],
  ["admin-suspended", "Admin workspace", "/admin"],
] as const;
for (const [state, label, href] of states) {
  test(`header and footer navigation: ${state}`, async ({ page }, info) => {
    await page.goto(`/navigation?state=${state}`);
    const footer = page.getByRole("contentinfo");
    await expect(
      footer.getByRole("link", { name: label, exact: true }),
    ).toHaveAttribute("href", href);
    const mobile = info.project.name === "mobile";
    if (mobile)
      await page.getByRole("button", { name: "Open navigation" }).click();
    const header = page.getByRole("navigation", {
      name: mobile ? "Mobile navigation" : "Main navigation",
      exact: true,
    });
    if (state === "visitor") {
      await expect(
        header.getByRole("link", { name: "Sign in", exact: true }),
      ).toHaveAttribute("href", "/login");
      await expect(
        header.getByRole("link", { name: label, exact: true }),
      ).toHaveCount(0);
    } else {
      await expect(
        header.getByRole("link", { name: label, exact: true }),
      ).toHaveAttribute("href", href);
      await expect(
        header.getByRole("link", { name: "Sign in", exact: true }),
      ).toHaveCount(0);
    }
    for (const other of [
      "Admin workspace",
      "Creator workspace",
      "Creator application",
      "Become a creator",
    ].filter((value) => value !== label)) {
      await expect(
        header.getByRole("link", { name: other, exact: true }),
      ).toHaveCount(0);
      await expect(
        footer.getByRole("link", { name: other, exact: true }),
      ).toHaveCount(0);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    if (mobile && state !== "visitor") {
      // The harness uses plain anchors; keep the fixture mounted while testing
      // the real React close callback (Next Link normally navigates in-app).
      await header
        .getByRole("link", { name: label, exact: true })
        .evaluate((link) => {
          link.addEventListener("click", (event) => event.preventDefault());
        });
      await header.getByRole("link", { name: label, exact: true }).click();
      await expect(
        page.getByRole("button", { name: "Open navigation" }),
      ).toBeVisible();
    }
  });
}
test("failed role lookup never advertises an active workspace", async ({
  page,
}) => {
  await page.goto("/navigation?state=error");
  await expect(
    page.getByRole("link", {
      name: /Admin workspace|Creator workspace|Become a creator|Creator application/,
    }),
  ).toHaveCount(0);
});
