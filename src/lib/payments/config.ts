import "server-only";
import type { PaymentEnvironment } from "./validation";
export const CASHFREE_API_VERSION = "2026-01-01";
export function paymentEnvironment(): PaymentEnvironment | null {
  return process.env.CASHFREE_ENV === "sandbox" ||
    process.env.CASHFREE_ENV === "production"
    ? process.env.CASHFREE_ENV
    : null;
}
export function paymentConfigStatus() {
  const mode = paymentEnvironment();
  const missing = [
    "CASHFREE_APP_ID",
    "CASHFREE_SECRET_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "CASHFREE_SITE_URL",
  ].filter((name) => !process.env[name]?.trim());
  let siteUrl: string | null = null;
  try {
    const url = new URL(process.env.CASHFREE_SITE_URL || "");
    // A deliberate origin only; never derive provider callbacks from a Host header.
    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      url.pathname === "/"
    )
      siteUrl = url.origin;
  } catch {
    /* Disabled until explicitly configured. */
  }
  const enabled =
    !!mode &&
    missing.length === 0 &&
    !!siteUrl &&
    (mode !== "production" ||
      process.env.CASHFREE_PRODUCTION_ENABLED === "true");
  return { enabled, mode, missing, siteUrl };
}
export function cashfreeConfig() {
  const status = paymentConfigStatus();
  if (!status.enabled || !status.mode || !status.siteUrl)
    throw new Error("Payments unavailable");
  return {
    mode: status.mode,
    siteUrl: status.siteUrl,
    appId: process.env.CASHFREE_APP_ID!,
    secret: process.env.CASHFREE_SECRET_KEY!,
    baseUrl:
      status.mode === "sandbox"
        ? "https://sandbox.cashfree.com/pg"
        : "https://api.cashfree.com/pg",
  };
}
