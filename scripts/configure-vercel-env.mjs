// Sends an explicit public-variable allowlist via stdin. Never uploads .env.local.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { spawn } from "node:child_process";
import { join } from "node:path";

const local = parseEnv(readFileSync(".env.local", "utf8"));
const mode = process.argv[2];
let values;
if (mode === "public") {
  const url = new URL(local.NEXT_PUBLIC_SUPABASE_URL || "");
  if (url.protocol !== "https:" || url.username || url.password)
    throw new Error("Expected a public HTTPS Supabase endpoint.");
  const key = local.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "";
  let isAnon = false;
  try {
    isAnon =
      JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString())
        .role === "anon";
  } catch {
    /* Modern publishable keys are not JWTs. */
  }
  if (!key.startsWith("sb_publishable_") && !isAnon)
    throw new Error(
      "Refusing to upload anything other than a Supabase publishable/anon key.",
    );
  values = {
    NEXT_PUBLIC_SUPABASE_URL: local.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
    ...(local.NEXT_PUBLIC_CONTACT_EMAIL
      ? { NEXT_PUBLIC_CONTACT_EMAIL: local.NEXT_PUBLIC_CONTACT_EMAIL }
      : {}),
  };
} else if (mode === "site") {
  const site = new URL(process.argv[3] || "");
  if (
    site.protocol !== "https:" ||
    site.username ||
    site.password ||
    site.search ||
    site.hash
  )
    throw new Error("Expected a public HTTPS production URL.");
  values = { NEXT_PUBLIC_SITE_URL: site.origin };
} else {
  throw new Error(
    "Usage: node scripts/configure-vercel-env.mjs public | site https://production-host",
  );
}

const cli =
  process.env.VERCEL_CLI_PATH ||
  join(process.env.APPDATA, "npm/node_modules/vercel/dist/vc.js");
for (const [name, value] of Object.entries(values)) {
  await new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [cli, "env", "add", name, "production", "--yes", "--force"],
      {
        env: { ...process.env, NO_UPDATE_NOTIFIER: "1" },
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true,
      },
    );
    // Avoid echoing CLI prompts, configuration values or authentication details.
    child.stdout.resume();
    child.stderr.resume();
    child.on("error", () =>
      reject(new Error(`Could not start Vercel for ${name}.`)),
    );
    child.on("close", (code) =>
      code === 0
        ? resolve()
        : reject(
            new Error(`Vercel could not configure ${name} (exit ${code}).`),
          ),
    );
    child.stdin.on("error", () => {});
    child.stdin.end(value);
  });
  console.log(`Configured ${name} for production.`);
}
