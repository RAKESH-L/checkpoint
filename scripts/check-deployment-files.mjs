import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import ignore from "ignore";
const exclusions = ignore().add(readFileSync(".vercelignore", "utf8"));
for (const path of [
  "src/utils/supabase/server.ts",
  "src/utils/supabase/client.ts",
  "src/app/page.tsx",
  "package.json",
  "scripts/sync-pdf-assets.mjs",
]) {
  assert.ok(existsSync(path), `Required file is missing: ${path}`);
  assert.equal(
    exclusions.ignores(path),
    false,
    `Required file is excluded: ${path}`,
  );
}
for (const path of [
  ".env.local",
  ".env.production",
  ".env",
  "supabase/migrations/001_marketplace.sql",
]) {
  assert.equal(
    exclusions.ignores(path),
    true,
    `Private/local-only file is not excluded: ${path}`,
  );
}
console.log(
  "Deployment exclusions verified: runtime Supabase clients included; environment files excluded.",
);
