// Prints only counts and variable names, never credential contents.
import { readFile, readdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
const names = [
  "CASHFREE_APP_ID",
  "CASHFREE_SECRET_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "CASHFREE_PAYOUTS_CLIENT_ID",
  "CASHFREE_PAYOUTS_CLIENT_SECRET",
  "CASHFREE_PAYOUTS_PUBLIC_KEY",
  "CASHFREE_PAYOUTS_PRODUCTION_CLIENT_ID",
  "CASHFREE_PAYOUTS_PRODUCTION_CLIENT_SECRET",
  "CASHFREE_PAYOUTS_PRODUCTION_PUBLIC_KEY",
];
const configured = names.filter((name) => process.env[name]);
const gitFiles = execFileSync(
  "git",
  ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
  { encoding: "utf8" },
)
  .split("\0")
  .filter(Boolean);
if (
  gitFiles.some(
    (file) => /^\.env(?:\.|$)/.test(file) && file !== ".env.example",
  )
)
  throw new Error("Private environment file is not ignored");
async function walk(dir) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return (
    await Promise.all(
      entries.map((entry) =>
        entry.isDirectory()
          ? walk(path.join(dir, entry.name))
          : [path.join(dir, entry.name)],
      ),
    )
  ).flat();
}
const clientFiles = await walk(".next/static");
const rendered = (await walk(".next/server/app")).filter((file) =>
  /\.(html|rsc|body)$/.test(file),
);
const files = [...new Set([...gitFiles, ...clientFiles, ...rendered])];
let leaks = 0;
for (const file of files) {
  const content = await readFile(file);
  if (
    configured.some((name) => content.includes(Buffer.from(process.env[name])))
  ) {
    console.log("Credential match in file: " + file);
    leaks++;
  }
  if (
    clientFiles.includes(file) &&
    names.some((name) => content.includes(Buffer.from(name)))
  ) {
    console.log("Server variable reference in client artifact: " + file);
    leaks++;
  }
}
console.log(
  JSON.stringify({
    scannedFiles: files.length,
    clientArtifacts: clientFiles.length,
    configuredCredentialNames: configured,
    leaks,
  }),
);
if (leaks) process.exitCode = 1;
