// Presence and safety checks only. Never print environment values or URLs.
if (process.argv[2]) process.loadEnvFile(process.argv[2]);
const production = process.env.VERCEL_ENV === "production";
const referenceName = production
  ? "CHECKPOINT_PRODUCTION_SUPABASE_REF"
  : "CHECKPOINT_PREVIEW_SUPABASE_REF";
const reference = production ? "tixeijvnvsmqsctecuac" : "xxmuayqfqnxewvkulsya";
const prefix = production
  ? "CASHFREE_PAYOUTS_PRODUCTION_"
  : "CASHFREE_PAYOUTS_";
const names = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "CASHFREE_ENV",
  "CASHFREE_PAYOUTS_ENV",
  "CASHFREE_PAYOUTS_ENABLED",
  prefix + "CLIENT_ID",
  prefix + "CLIENT_SECRET",
  referenceName,
];
let isolated = false;
const expectedReference = process.argv[3];
try {
  isolated =
    process.env[referenceName] === reference &&
    new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin ===
      `https://${reference}.supabase.co`;
} catch {
  /* Missing configuration. */
}
console.log(
  JSON.stringify({
    present: names.filter((name) => !!process.env[name]),
    missing: names.filter((name) => !process.env[name]),
    pgSandbox: process.env.CASHFREE_ENV === "sandbox",
    pgProductionEnabled: process.env.CASHFREE_PRODUCTION_ENABLED === "true",
    payoutSandbox: process.env.CASHFREE_PAYOUTS_ENV === "sandbox",
    payoutExecutionEnabled: process.env.CASHFREE_PAYOUTS_ENABLED === "true",
    productionDeployment: production,
    isolatedDatabaseReferenceMatches: isolated,
    ...(expectedReference
      ? {
          expectedProjectReferenceMatches:
            isolated && process.env[referenceName] === expectedReference,
        }
      : {}),
  }),
);
if (
  expectedReference &&
  (!isolated || process.env[referenceName] !== expectedReference)
)
  process.exitCode = 1;
