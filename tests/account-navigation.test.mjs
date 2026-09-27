import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const result = await build({
  entryPoints: ["src/lib/account-navigation.ts"],
  bundle: true,
  write: false,
  platform: "node",
  format: "esm",
});
const { accountNavigation } = await import(
  "data:text/javascript;base64," +
    Buffer.from(result.outputFiles[0].text).toString("base64")
);
for (const [name, signedIn, role, status, label, href] of [
  ["visitor", false, null, null, "Become a creator", "/become-a-creator"],
  ["user", true, "user", null, "Become a creator", "/become-a-creator"],
  [
    "pending",
    true,
    "user",
    "pending",
    "Creator application",
    "/become-a-creator",
  ],
  [
    "rejected",
    true,
    "user",
    "rejected",
    "Creator application",
    "/become-a-creator",
  ],
  ["approved", true, "creator", "approved", "Creator workspace", "/creator"],
  [
    "suspended",
    true,
    "user",
    "suspended",
    "Creator application",
    "/become-a-creator",
  ],
  ["admin", true, "admin", null, "Admin workspace", "/admin"],
  [
    "inconsistent approval",
    true,
    "user",
    "approved",
    "Creator application",
    "/become-a-creator",
  ],
])
  test(`navigation: ${name}`, () => {
    const link = accountNavigation(signedIn, role, status);
    assert.equal(link.label, label);
    assert.equal(link.href, href);
  });
test("admin takes precedence over every creator status", () => {
  for (const status of [null, "pending", "approved", "rejected", "suspended"]) {
    assert.deepEqual(accountNavigation(true, "admin", status), {
      label: "Admin workspace",
      href: "/admin",
      accountType: "admin",
    });
  }
});
