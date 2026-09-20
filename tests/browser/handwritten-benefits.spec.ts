import { test, expect } from "@playwright/test";

test("learning steps show distinct examples and respect motion controls", async ({
  page,
}) => {
  await page.goto("/");
  const panel = page.locator("#learning-example");
  const steps = page.locator('[aria-controls="learning-example"]');
  const headings = [
    "Start with the concept.",
    "One concept. A few useful connections.",
    "Turn the idea into an interview answer.",
  ];
  for (const index of [0, 1, 2, 0]) {
    await steps.nth(index).click();
    await expect(steps.nth(index)).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.locator('[aria-controls="learning-example"][aria-pressed="true"]'),
    ).toHaveCount(1);
    await expect(
      panel.getByRole("heading", { name: headings[index], exact: true }),
    ).toBeVisible();
    await expect(panel.getByText("GET /users/42", { exact: true })).toHaveCount(
      index === 0 ? 1 : 0,
    );
    await expect(panel.getByText("Safer retries", { exact: true })).toHaveCount(
      index === 1 ? 1 : 0,
    );
    await expect(
      panel.getByText("What is idempotency in REST APIs?", { exact: true }),
    ).toHaveCount(index === 2 ? 1 : 0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
  }
  await panel.getByRole("button", { name: "Pause animation" }).click();
  await steps.nth(1).click();
  await expect(
    panel.getByRole("button", { name: "Play animation" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(panel.locator(".mindmap-line")).toHaveCSS(
    "animation-play-state",
    "paused",
  );
  await expect(panel.locator(".handwritten-transition")).toHaveCSS(
    "opacity",
    "1",
  );
  await panel.getByRole("button", { name: "Play animation" }).click();
  await expect(panel.locator(".mindmap-line")).toHaveCSS(
    "animation-play-state",
    "running",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await steps.nth(2).focus();
  await page.keyboard.press("Enter");
  await expect(
    panel.getByRole("heading", { name: headings[2], exact: true }),
  ).toBeVisible();
  await expect(panel.locator(".handwritten-transition")).toHaveCSS(
    "animation-name",
    "none",
  );
  await expect(
    panel.getByRole("button", { name: "Pause animation" }),
  ).toBeHidden();
});
