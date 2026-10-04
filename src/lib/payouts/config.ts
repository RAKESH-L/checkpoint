import "server-only";

export function payoutConfigStatus() {
  const missing = [
    "CASHFREE_PAYOUTS_CLIENT_ID",
    "CASHFREE_PAYOUTS_CLIENT_SECRET",
    "CHECKPOINT_PREVIEW_SUPABASE_REF",
    "SUPABASE_SERVICE_ROLE_KEY",
  ].filter((name) => !process.env[name]?.trim());
  let isolated = false;
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "");
    isolated =
      !!process.env.CHECKPOINT_PREVIEW_SUPABASE_REF &&
      url.origin ===
        `https://${process.env.CHECKPOINT_PREVIEW_SUPABASE_REF}.supabase.co`;
  } catch {
    /* Disabled until configured. */
  }
  const configured =
    missing.length === 0 &&
    isolated &&
    process.env.CASHFREE_PAYOUTS_ENV === "sandbox" &&
    process.env.CASHFREE_ENV === "sandbox" &&
    process.env.VERCEL_ENV !== "production";
  const enabled = configured && process.env.CASHFREE_PAYOUTS_ENABLED === "true";
  return { enabled, configured, missing, isolated };
}

export function payoutConfig() {
  if (!payoutConfigStatus().enabled)
    throw new Error("Sandbox payout execution is disabled or unconfigured.");
  return payoutReconciliationConfig();
}

// Receiving evidence and querying existing transfers must survive an execution stop.
export function payoutReconciliationConfig() {
  if (!payoutConfigStatus().configured)
    throw new Error("Sandbox payout reconciliation is not configured.");
  return {
    baseUrl: "https://sandbox.cashfree.com/payout",
    apiVersion: "2024-01-01",
    clientId: process.env.CASHFREE_PAYOUTS_CLIENT_ID!,
    clientSecret: process.env.CASHFREE_PAYOUTS_CLIENT_SECRET!,
    publicKey: process.env.CASHFREE_PAYOUTS_PUBLIC_KEY,
  };
}

export function requirePreviewFinance() {
  if (
    !payoutConfigStatus().isolated ||
    process.env.CASHFREE_ENV !== "sandbox" ||
    process.env.VERCEL_ENV === "production"
  )
    throw new Error("An isolated Preview database is required.");
}
