import { test, expect } from "@playwright/test";
import { pdfFixture } from "./pdf-fixture";
test("settings form validates whole MB values and new note displays current limit", async ({
  page,
}) => {
  await page.goto("/?limit=65");
  await expect(page.getByText(/PDF only.*up to 65 MB/)).toBeVisible();
  const input = page.getByRole("spinbutton", {
    name: "PDF Upload Limit",
    exact: true,
  });
  await expect(input).toHaveValue("65");
  for (const invalid of ["0", "101", "25.5", ""]) {
    await input.fill(invalid);
    await page.getByRole("button", { name: "Save upload settings" }).click();
    await expect(page.getByRole("alert")).toHaveText(
      "Choose a value between 1 MB and 100 MB.",
    );
  }
  for (const valid of ["25", "30", "65", "90", "100"]) {
    await input.fill(valid);
    await page.getByRole("button", { name: "Save upload settings" }).click();
    await expect(page.getByRole("status")).toHaveText(
      `PDF upload limit updated to ${valid} MB.`,
    );
  }
  expect(await page.evaluate(() => window.settingsSaved)).toBe(100);
});
test("browser validator obeys configured limits, never exceeds 100 MB, and leaves images at 5 MB", async ({
  page,
}) => {
  await page.goto("/");
  const results = await page.evaluate(async () => {
    const output = [];
    for (const [limit, size, allowed] of [
      [25, 20, true],
      [25, 26, false],
      [65, 60, true],
      [65, 66, false],
      [100, 100, true],
      [100, 100 + 1 / 1048576, false],
      [999, 101, false],
    ]) {
      const file = new File(["%PDF-1.7\n"], "test.pdf", {
        type: "application/pdf",
      });
      // Exercise the real browser validator at each byte boundary without allocating hundreds of MB.
      Object.defineProperty(file, "size", {
        value: Math.round(Number(size) * 1048576),
      });
      try {
        await window.validateUpload(file, "pdf", Number(limit));
        output.push({ allowed, passed: true });
      } catch {
        output.push({ allowed, passed: false });
      }
    }
    for (const kind of ["cover", "preview"] as const) {
      const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], "image.jpg", {
        type: "image/jpeg",
      });
      Object.defineProperty(file, "size", { value: 5 * 1048576 + 1 });
      try {
        await window.validateUpload(file, kind, 100);
        output.push({ allowed: false, passed: true });
      } catch {
        output.push({ allowed: false, passed: false });
      }
    }
    return output;
  });
  expect(results.every((r) => r.allowed === r.passed)).toBeTruthy();
});
test("configured limit rejects new oversized PDFs with a friendly error", async ({
  page,
}) => {
  await page.goto("/?limit=1");
  const original = pdfFixture();
  const padded = Buffer.concat([original, Buffer.alloc(1048576)]);
  await page.getByLabel(/^Private PDF/).setInputFiles({
    name: "large.pdf",
    mimeType: "application/pdf",
    buffer: padded,
  });
  await expect(page.getByRole("alert")).toHaveText(
    "This PDF is larger than the current 1 MB upload limit.",
  );
  expect(await page.evaluate(() => window.uploads.length)).toBe(0);
});

test("lowering the limit does not block preview regeneration of an existing larger PDF", async ({
  page,
}) => {
  await page.goto("/?edit=1&limit=1");
  const bytes = pdfFixture(6, false, 2 * 1048576);
  await page.evaluate((data) => {
    window.existingPdf = new File(
      [Uint8Array.from(atob(data), (c) => c.charCodeAt(0))],
      "existing.pdf",
      { type: "application/pdf" },
    );
  }, bytes.toString("base64"));
  await page.getByLabel(/Replace existing cover/).check();
  await page.getByRole("button", { name: "Prepare customer preview" }).click();
  await expect(
    page.getByRole("img", { name: "Page 4 - Locked" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Publish Note" }).click();
  await expect(page.getByText("Note saved successfully.")).toBeVisible();
  expect(
    await page.evaluate(
      () => window.uploads.filter((f) => f.bucket === "notes-pdfs").length,
    ),
  ).toBe(0);
});
