import { test, expect } from "@playwright/test";

test("official branding, policies, contact and metadata", async ({
  page,
}, testInfo) => {
  test.setTimeout(180000);
  const routes = [
    "/",
    "/login",
    "/about",
    "/contact",
    "/terms",
    "/privacy",
    "/refund-policy",
    "/delivery-policy",
    "/disclaimer",
  ];
  for (const route of routes) {
    await page.goto(route);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const ownership = "Checkpoint is owned and operated by Lokesh Rakesh.";
    await expect(
      page.getByRole("contentinfo").getByText(ownership, { exact: true }),
    ).toBeVisible();
    if (["/contact", "/terms", "/privacy"].includes(route))
      await expect(
        page.getByRole("main").getByText(ownership, { exact: false }),
      ).toBeVisible();

    const logo = page
      .getByRole("navigation", { name: "Main navigation", exact: true })
      .getByRole("img", { name: "Checkpoint", exact: true });
    await expect(logo).toBeVisible();
    await expect(logo).toHaveAttribute("src", "/brand/checkpoint-logo.png");
    await expect
      .poll(() =>
        logo.evaluate(
          (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
        ),
      )
      .toBeTruthy();
    const ratio = await logo.evaluate((img: HTMLImageElement) => {
      const rect = img.getBoundingClientRect();
      return Math.abs(
        rect.width / rect.height - img.naturalWidth / img.naturalHeight,
      );
    });
    expect(ratio).toBeLessThan(0.02);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBeTruthy();
    await expect(
      page
        .getByRole("contentinfo")
        .getByRole("link", { name: "checkpoint.needhelp@gmail.com" }),
    ).toHaveAttribute("href", "mailto:checkpoint.needhelp@gmail.com");
    await expect(page.locator('meta[name="application-name"]')).toHaveAttribute(
      "content",
      "Checkpoint",
    );
    if (!["/", "/login"].includes(route))
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        `https://checkpoint-sigma-three.vercel.app${route}`,
      );
    for (const img of await page.locator('img[src^="/brand/"]').all()) {
      await img.scrollIntoViewIfNeeded();
      await expect
        .poll(() =>
          img.evaluate(
            (el: HTMLImageElement) => el.complete && el.naturalWidth > 0,
          ),
        )
        .toBeTruthy();
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    if (["/about", "/terms", "/contact"].includes(route))
      await page.screenshot({
        path: testInfo.outputPath(`${route.slice(1)}.png`),
        fullPage: true,
        animations: "disabled",
      });
    if (route === "/") {
      await page.screenshot({
        path: testInfo.outputPath("navbar.png"),
        animations: "disabled",
      });
      await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
      await page.screenshot({
        path: testInfo.outputPath("footer.png"),
        animations: "disabled",
      });
    }
  }
  await page.goto("/legal/terms");
  await expect(page).toHaveURL(/\/terms$/);
  await expect(page.getByText("Policy publication coming soon")).toHaveCount(0);
  await page.goto("/contact");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByLabel("Name", { exact: true })).toBeFocused();
  await expect(page.getByLabel("Subject")).toHaveCount(1);
  // No production messages are submitted by this read-only UI test.
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login$/);
});

test("wide high-DPI and narrow retina branding", async ({
  browser,
  baseURL,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Explicit viewport coverage runs once.",
  );
  for (const [name, width, height, deviceScaleFactor] of [
    ["wide", 1920, 1080, 2],
    ["narrow", 320, 800, 3],
  ] as const) {
    const context = await browser.newContext({
      baseURL,
      viewport: { width, height },
      deviceScaleFactor,
    });
    const page = await context.newPage();
    for (const path of ["/about", "/terms", "/login", "/contact"]) {
      await page.goto(path);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBeTruthy();
      for (const img of await page.locator('img[src^="/brand/"]').all()) {
        await img.scrollIntoViewIfNeeded();
        await expect
          .poll(() =>
            img.evaluate(
              (el: HTMLImageElement) => el.complete && el.naturalWidth > 0,
            ),
          )
          .toBeTruthy();
        const quality = await img.evaluate((el: HTMLImageElement) => ({
          natural: el.naturalWidth,
          displayed: el.getBoundingClientRect().width,
          ratio:
            el.getBoundingClientRect().width /
            el.getBoundingClientRect().height,
          originalRatio: el.naturalWidth / el.naturalHeight,
        }));
        expect(Math.abs(quality.ratio - quality.originalRatio)).toBeLessThan(
          0.02,
        );
        // Logos have ample source pixels even on retina screens.
        if (!(await img.getAttribute("src"))?.includes("poster"))
          expect(quality.natural).toBeGreaterThanOrEqual(
            quality.displayed * deviceScaleFactor,
          );
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
        path: testInfo.outputPath(`${name}-${path.slice(1)}.png`),
        fullPage: true,
        animations: "disabled",
      });
    }
    await context.close();
  }
});
