import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { transform } from "esbuild";
const source = await readFile(
  new URL("../src/lib/upload-limits.ts", import.meta.url),
  "utf8",
);
const { code } = await transform(source, { loader: "ts", format: "esm" });
const {
  resolvePdfUploadLimit,
  parsePdfUploadLimit,
  mbToBytes,
  validatePdfSize,
} = await import(
  `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`
);
test("configured boundaries and absolute maximum are distinct", () => {
  for (const [limit, allowed, rejected] of [
    [25, 20, 26],
    [65, 60, 66],
    [100, 100, 100.000001],
  ]) {
    assert.doesNotThrow(() => validatePdfSize(mbToBytes(allowed), limit));
    assert.throws(
      () => validatePdfSize(Math.ceil(mbToBytes(rejected)), limit),
      new RegExp(`current ${limit} MB`),
    );
  }
  assert.equal(mbToBytes(65), 68157440);
  for (const value of ["0", "-1", "101", "65.5", "hello", "", null])
    assert.throws(() => parsePdfUploadLimit(value));
  for (const value of ["1", "25", "30", "40", "65", "90", "100"])
    assert.equal(parsePdfUploadLimit(value), Number(value));
  assert.equal(resolvePdfUploadLimit(1000), 100);
  assert.equal(resolvePdfUploadLimit(-5), 1);
  assert.equal(resolvePdfUploadLimit(65.9), 65);
  for (const value of [undefined, null, "65", NaN, Infinity])
    assert.equal(resolvePdfUploadLimit(value), 25);
  assert.throws(() => validatePdfSize(mbToBytes(100) + 1, 999));
});
