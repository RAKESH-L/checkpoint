import "server-only";
import { safeReturnTo } from "./payments/validation";

// Never construct authentication redirects from an untrusted Host header.
export function authOrigin() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (!configured) throw new Error("Authentication origin is not configured");
  const url = new URL(configured);
  const local =
    url.protocol === "http:" &&
    ["localhost", "127.0.0.1"].includes(url.hostname);
  if (
    (!local && url.protocol !== "https:") ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw new Error("Invalid authentication origin");
  return url.origin;
}
export function authCallbackUrl(next: unknown, recovery = false) {
  const url = new URL("/auth/callback", authOrigin());
  url.searchParams.set("next", safeReturnTo(next) || "/library");
  if (recovery) url.searchParams.set("flow", "recovery");
  return url.toString();
}
