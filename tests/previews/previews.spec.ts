import { test, expect } from "@playwright/test";
import { pdfFixture } from "./pdf-fixture";
async function fillNew(page: import("@playwright/test").Page) {
  await page.getByLabel("Title", { exact: true }).fill("New interview notes");
  await page
    .getByRole("combobox", { name: "Category", exact: true })
    .selectOption({ label: "Java" });
  await page.getByLabel(/^Private PDF/).setInputFiles({
    name: "notes.pdf",
    mimeType: "application/pdf",
    buffer: pdfFixture(),
  });
  await expect(page.getByText("6 pages detected")).toBeVisible();
}
test("prices, carousel boundaries, keyboard, locked CTA and mobile layout", async ({
  page,
}) => {
  await page.goto("/");
  const discount = page.getByRole("region", { name: "Discount price" });
  await expect(discount.locator("del")).toContainText("20.00");
  await expect(discount.locator("[data-current-price]")).toContainText("15.00");
  await expect(discount.getByText("25% OFF")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Equal price" }).locator("del"),
  ).toHaveCount(0);
  const viewer = page.getByRole("region", {
    name: "Preview of Preview test notes",
  });
  await expect(viewer.getByText("1 / 4")).toBeVisible();
  await expect(
    viewer.getByRole("button", { name: "Previous preview" }),
  ).toBeDisabled();
  await viewer.getByRole("button", { name: "Next preview" }).click();
  await viewer.focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    viewer.getByText("Locked preview page", { exact: true }),
  ).toBeVisible();
  await expect(viewer.getByRole("img")).toHaveAttribute("src", /-locked.webp$/);
  await viewer.getByRole("button", { name: /Purchase/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await viewer.getByRole("button", { name: "Next preview" }).click();
  await expect(
    viewer.getByRole("button", { name: "Next preview" }),
  ).toBeDisabled();
  await viewer.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(viewer.getByText("3 / 4")).toBeVisible();
  await viewer.screenshot({
    path: test.info().outputPath("locked-preview.png"),
    animations: "disabled",
    timeout: 10000,
  });
  expect(
    await page.evaluate(
      () =>
        window.noteSlides({ ...window.testNote, cover_source: "uploaded" })
          .length,
    ),
  ).toBe(5);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});
test("one PDF generates cover, readable previews and permanently obscured locked uploads", async ({
  page,
}) => {
  await page.goto("/");
  await fillNew(page);
  await page.getByRole("button", { name: "Prepare customer preview" }).click();
  await expect(
    page.getByRole("img", { name: "Page 4 - Locked" }),
  ).toBeVisible();
  await expect(page.getByRole("img", { name: "Page 5" })).toHaveCount(0);
  await page.getByRole("button", { name: "Save Draft" }).click();
  await expect(page.getByText("Note saved successfully.")).toBeVisible();
  const results = await page.evaluate(async () => {
    const files = window.uploads;
    const locked = files.filter((f) => f.path.endsWith("-locked.webp"));
    const pixels = await Promise.all(
      locked.map(async (f) => {
        const image = await createImageBitmap(f.file);
        const c = document.createElement("canvas");
        c.width = image.width;
        c.height = image.height;
        const ctx = c.getContext("2d")!;
        ctx.drawImage(image, 0, 0);
        image.close();
        // Clear fixture pages contain black glyphs; locked exports have no recoverable glyph pixels.
        const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
        let darkest = 255;
        for (let i = 0; i < pixels.length; i += 4)
          darkest = Math.min(darkest, pixels[i], pixels[i + 1], pixels[i + 2]);
        return darkest;
      }),
    );
    return {
      buckets: files.map((f) => f.bucket),
      locked: locked.length,
      pixels,
      saved: window.saved,
    };
  });
  expect(results.buckets.filter((b) => b === "notes-pdfs")).toHaveLength(1);
  expect(results.buckets.filter((b) => b === "note-covers")).toHaveLength(1);
  expect(results.buckets.filter((b) => b === "note-previews")).toHaveLength(4);
  expect(results.locked).toBe(2);
  expect(results.pixels.every((n) => n > 100)).toBeTruthy();
  expect(results.saved?.cover_source).toBe("generated");
  const previews = JSON.parse(String(results.saved?.previews));
  expect(previews.map((p: { preview_type: string }) => p.preview_type)).toEqual(
    ["public", "public", "locked", "locked"],
  );
});
test("custom cover wins and zero public pages never produce a clear generated cover", async ({
  page,
}) => {
  await page.goto("/");
  await fillNew(page);
  const image = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1kAAAAASUVORK5CYII=",
    "base64",
  );
  await page.getByLabel(/^Cover image/).setInputFiles({
    name: "custom.png",
    mimeType: "image/png",
    buffer: image,
  });
  await page.getByRole("button", { name: "Save Draft" }).click();
  await expect(page.getByText("Note saved successfully.")).toBeVisible();
  expect(await page.evaluate(() => window.saved?.cover_source)).toBe(
    "uploaded",
  );
  expect(
    await page.evaluate(
      () => window.uploads.find((f) => f.bucket === "note-covers")?.file.name,
    ),
  ).toBe("custom.png");
  await page.goto("/");
  await fillNew(page);
  await page.getByLabel("Public Preview Pages", { exact: true }).fill("0");
  await page.getByRole("button", { name: "Save Draft" }).click();
  await expect(page.getByText("Note saved successfully.")).toBeVisible();
  expect(
    await page.evaluate(
      () => window.uploads.find((f) => f.bucket === "note-covers")?.path,
    ),
  ).toMatch(/-locked.webp$/);
});
test("invalid PDF and counts fail cleanly; partial uploads and failed saves are cleaned up", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel(/^Private PDF/).setInputFiles({
    name: "bad.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 corrupted"),
  });
  await expect(page.getByRole("alert")).toContainText("cannot be read");
  await fillNew(page);
  await page.getByLabel("Public Preview Pages", { exact: true }).fill("6");
  await page.getByRole("button", { name: "Prepare customer preview" }).click();
  await expect(page.getByRole("alert")).toContainText("at most 6");
  await page.getByLabel("Public Preview Pages", { exact: true }).fill("2");
  await page.evaluate(() => {
    window.failUploadAt = 3;
  });
  await page.getByRole("button", { name: "Save Draft" }).click();
  await expect(page.getByRole("alert")).toContainText("Could not upload");
  expect(await page.evaluate(() => window.removals.length)).toBe(2);
  expect(await page.evaluate(() => window.saved)).toBeNull();
  await page.goto("/");
  await fillNew(page);
  await page.evaluate(() => {
    window.failSave = true;
  });
  await page.getByRole("button", { name: "Save Draft" }).click();
  await expect(page.getByRole("alert")).toContainText("Simulated save failure");
  expect(await page.evaluate(() => window.removals.length)).toBe(6);
});
test("pricing-only edits keep assets; replacing PDF preserves a custom cover", async ({
  page,
}) => {
  await page.goto("/?edit=1");
  await page.getByLabel("Original Price (INR)", { exact: true }).fill("25.50");
  await page.getByRole("button", { name: "Publish Note" }).click();
  await expect(page.getByText("Note saved successfully.")).toBeVisible();
  expect(await page.evaluate(() => window.uploads.length)).toBe(0);
  expect(Number(await page.evaluate(() => window.saved?.original_price))).toBe(
    25.5,
  );
  await page.goto("/?edit=1");
  await page.getByLabel(/^Private PDF/).setInputFiles({
    name: "replacement.pdf",
    mimeType: "application/pdf",
    buffer: pdfFixture(),
  });
  await expect(page.getByText("6 pages detected")).toBeVisible();
  await page.getByRole("button", { name: "Publish Note" }).click();
  await expect(page.getByText("Note saved successfully.")).toBeVisible();
  expect(
    await page.evaluate(
      () => window.uploads.filter((f) => f.bucket === "note-covers").length,
    ),
  ).toBe(0);
  expect(await page.evaluate(() => window.saved?.cover_path)).toBe(
    "cover.webp",
  );
});

test("cover removal and count changes regenerate from the private PDF; image failures upload nothing", async ({
  page,
}) => {
  await page.goto("/?edit=1");
  await page.evaluate((bytes) => {
    window.existingPdf = new File([new Uint8Array(bytes)], "private.pdf", {
      type: "application/pdf",
    });
  }, Array.from(pdfFixture()));
  await page.getByLabel(/Replace existing cover/).check();
  await page.getByLabel("Public Preview Pages", { exact: true }).fill("1");
  await page.getByLabel("Locked Preview Pages", { exact: true }).fill("1");
  await page.getByRole("button", { name: "Prepare customer preview" }).click();
  await expect(
    page.getByRole("img", { name: "Page 2 - Locked" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Publish Note" }).click();
  await expect(page.getByText("Note saved successfully.")).toBeVisible();
  expect(await page.evaluate(() => window.saved?.cover_source)).toBe(
    "generated",
  );
  expect(
    await page.evaluate(
      () => window.uploads.filter((f) => f.bucket === "note-previews").length,
    ),
  ).toBe(2);
  expect(
    await page.evaluate(
      () => window.uploads.filter((f) => f.bucket === "notes-pdfs").length,
    ),
  ).toBe(0);
  await page.goto("/");
  await fillNew(page);
  await page.evaluate(() => {
    HTMLCanvasElement.prototype.toBlob = function (callback) {
      callback(null);
    };
  });
  await page.getByRole("button", { name: "Save Draft" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Could not render PDF page",
  );
  expect(await page.evaluate(() => window.uploads.length)).toBe(0);
});
test("zero-page PDF is rejected before uploads", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel(/^Private PDF/).setInputFiles({
    name: "empty.pdf",
    mimeType: "application/pdf",
    buffer: pdfFixture(0),
  });
  await expect(page.getByRole("alert")).toContainText("cannot be read");
  expect(await page.evaluate(() => window.uploads.length)).toBe(0);
});

test("password-protected PDF is rejected without leaving the form busy", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel(/^Private PDF/).setInputFiles({
    name: "encrypted.pdf",
    mimeType: "application/pdf",
    buffer: pdfFixture(1, true),
  });
  await expect(page.getByRole("alert")).toContainText(
    "without password protection",
  );
  await expect(page.getByLabel(/^Private PDF/)).toBeEnabled();
  expect(await page.evaluate(() => window.uploads.length)).toBe(0);
});
