import { test, expect } from "@playwright/test";
for (const state of ["ready", "disabled"] as const) {
  test(`card and detail purchase controls follow ${state} readiness`, async ({
    page,
  }) => {
    let paymentRequests = 0;
    await page.route("**/api/payments/**", (route) => {
      paymentRequests++;
      return route.abort();
    });
    await page.goto(`/?card-readiness=${state}`);
    for (const label of ["Homepage cards", "Explore Notes cards"]) {
      const section = page.getByRole("region", { name: label, exact: true });
      if (state === "ready") {
        await expect(
          section.getByRole("link", { name: "Buy Now" }),
        ).toHaveAttribute("href", "/notes/preview-test?checkout=1");
        await expect(section.getByText(/Coming Soon/i)).toHaveCount(0);
      } else {
        await section
          .getByRole("button", { name: /Purchase.*Coming Soon/ })
          .click();
        await expect(page.getByRole("dialog")).toContainText(
          "Purchases are not available right now",
        );
        await page.keyboard.press("Escape");
      }
      const next = section.getByRole("button", { name: "Next preview" });
      while (await next.isEnabled()) await next.click();
      const preview = section.getByRole("region", { name: /Preview of/ });
      if (state === "ready")
        await expect(
          preview.getByRole("link", { name: "Buy Now" }),
        ).toHaveAttribute("href", "/notes/preview-test?checkout=1");
      else
        await expect(
          preview.getByRole("button", { name: /Purchase.*Coming Soon/ }),
        ).toBeVisible();
    }
    const detail = page.getByRole("region", {
      name: "Note detail purchase",
      exact: true,
    });
    if (state === "ready") {
      await expect(
        detail.getByRole("link", { name: "Buy Now" }),
      ).toHaveAttribute(
        "href",
        "/login?next=%2Fnotes%2Fpreview-test%3Fcheckout%3D1",
      );
      await page
        .getByRole("region", { name: "Homepage cards", exact: true })
        .getByRole("link", { name: "Buy Now" })
        .last()
        .click();
      await expect(page).toHaveURL(/\/notes\/preview-test\?checkout=1$/);
    } else
      await expect(
        detail.getByRole("button", { name: /Purchase.*Coming Soon/ }),
      ).toBeVisible();
    expect(paymentRequests).toBe(0);
  });
}
