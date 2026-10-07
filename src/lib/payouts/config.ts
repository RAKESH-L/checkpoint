import "server-only";
export type PayoutEnvironment = "sandbox" | "production";
const references = {
  sandbox: "xxmuayqfqnxewvkulsya",
  production: "tixeijvnvsmqsctecuac",
} as const;
export function payoutConfigStatus() {
  const production = process.env.VERCEL_ENV === "production";
  const environment: PayoutEnvironment = production ? "production" : "sandbox";
  const referenceName = production
    ? "CHECKPOINT_PRODUCTION_SUPABASE_REF"
    : "CHECKPOINT_PREVIEW_SUPABASE_REF";
  const prefix = production
    ? "CASHFREE_PAYOUTS_PRODUCTION_"
    : "CASHFREE_PAYOUTS_";
  const credentialNames = {
    id: prefix + "CLIENT_ID",
    secret: prefix + "CLIENT_SECRET",
    publicKey: prefix + "PUBLIC_KEY",
  };
  const missing = [
    credentialNames.id,
    credentialNames.secret,
    referenceName,
    "SUPABASE_SERVICE_ROLE_KEY",
  ].filter((name) => !process.env[name]?.trim());
  let isolated = false;
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "");
    isolated =
      process.env[referenceName] === references[environment] &&
      url.origin === `https://${references[environment]}.supabase.co` &&
      !url.username &&
      !url.password &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash;
  } catch {
    /* Invalid identity fails closed. */
  }
  const deploymentValid =
    production ||
    [undefined, "preview", "development"].includes(process.env.VERCEL_ENV);
  const identityValid =
    isolated &&
    deploymentValid &&
    process.env.CASHFREE_ENV === environment &&
    process.env.CASHFREE_PAYOUTS_ENV === environment;
  const configured = identityValid && missing.length === 0;
  return {
    environment,
    credentialNames,
    identityValid,
    configured,
    missing,
    isolated,
    enabled: configured && process.env.CASHFREE_PAYOUTS_ENABLED === "true",
  };
}
export function requireFinanceEnvironment(): PayoutEnvironment {
  const status = payoutConfigStatus();
  if (!status.identityValid)
    throw new Error("Financial environment identity mismatch.");
  return status.environment;
}
export function payoutConfig() {
  if (!payoutConfigStatus().enabled)
    throw new Error("Payout execution is disabled or unconfigured.");
  return payoutReconciliationConfig();
}
export function payoutReconciliationConfig() {
  const status = payoutConfigStatus();
  if (!status.configured)
    throw new Error("Payout reconciliation is not configured.");
  return {
    environment: status.environment,
    baseUrl:
      status.environment === "production"
        ? "https://api.cashfree.com/payout"
        : "https://sandbox.cashfree.com/payout",
    apiVersion: "2024-01-01",
    clientId: process.env[status.credentialNames.id]!,
    clientSecret: process.env[status.credentialNames.secret]!,
    publicKey: process.env[status.credentialNames.publicKey],
  };
}
