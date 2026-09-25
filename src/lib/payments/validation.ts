export const paymentStatuses = [
  "created",
  "pending",
  "paid",
  "failed",
  "cancelled",
  "refunded",
] as const;
export type PaymentEnvironment = "sandbox" | "production";
export const MIN_PAYMENT_MINOR = 100; // Cashfree minimum: INR 1.00.
export type CheckoutContext = {
  enabled: boolean;
  mode: PaymentEnvironment | null;
  signedIn: boolean;
  purchased: boolean;
  noteSlug: string;
  noteTitle: string;
  originalPrice: number;
  discountedPrice: number;
};
export function moneyMinor(value: unknown): number {
  const text = String(value);
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(text)) throw new Error("Invalid amount");
  const [whole, fraction = ""] = text.split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor) || minor < MIN_PAYMENT_MINOR)
    throw new Error("Invalid amount");
  return minor;
}
export function validSlug(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) &&
    value.length <= 180
  );
}
export function validOrderId(value: unknown): value is string {
  return typeof value === "string" && /^cp_[sp]_[a-f0-9]{32}$/.test(value);
}
export function checkoutInput(body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new Error("Invalid checkout");
  const input = body as Record<string, unknown>;
  if (
    Object.keys(input).some((key) => !["note_slug", "phone"].includes(key)) ||
    !validSlug(input.note_slug) ||
    typeof input.phone !== "string"
  )
    throw new Error("Invalid checkout");
  const phone = input.phone.replace(/[\s()-]/g, "").replace(/^\+91/, "");
  if (!/^[6-9]\d{9}$/.test(phone))
    throw new Error("Enter a valid 10-digit Indian mobile number.");
  return { note_slug: input.note_slug, phone };
}
export function safeReturnTo(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (value === "/library" || value === "/") return value;
  if (
    /^\/notes\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\?checkout=1)?$/.test(value) &&
    value.length < 220
  )
    return value;
  if (/^\/payment\/status\?order_id=cp_[sp]_[a-f0-9]{32}$/.test(value))
    return value;
  return null;
}
