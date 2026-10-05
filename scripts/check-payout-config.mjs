// Presence and safety checks only. Never print environment values or URLs.
if (process.argv[2]) process.loadEnvFile(process.argv[2]);
const names = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "CASHFREE_ENV",
  "CASHFREE_PAYOUTS_ENV",
  "CASHFREE_PAYOUTS_ENABLED",
  "CASHFREE_PAYOUTS_CLIENT_ID",
  "CASHFREE_PAYOUTS_CLIENT_SECRET",
  "CHECKPOINT_PREVIEW_SUPABASE_REF",
];
let isolated = false;
const expectedReference = process.argv[3];
try {
  isolated =
    !!process.env.CHECKPOINT_PREVIEW_SUPABASE_REF &&
    new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin ===
      `https://${process.env.CHECKPOINT_PREVIEW_SUPABASE_REF}.supabase.co`;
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
    isolatedPreviewReferenceMatches: isolated,
    ...(expectedReference
      ? {
          expectedProjectReferenceMatches:
            isolated &&
            process.env.CHECKPOINT_PREVIEW_SUPABASE_REF === expectedReference,
        }
      : {}),
  }),
);
if (
  expectedReference &&
  (!isolated ||
    process.env.CHECKPOINT_PREVIEW_SUPABASE_REF !== expectedReference)
)
  process.exitCode = 1;
