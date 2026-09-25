import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
export function verifyWebhook(
  raw: Buffer,
  timestamp: string | null,
  signature: string | null,
  secret: string,
): boolean {
  if (
    !timestamp ||
    !/^\d{10,16}$/.test(timestamp) ||
    !signature ||
    !/^[A-Za-z0-9+/]{43}=$/.test(signature) ||
    !secret
  )
    return false;
  const expected = createHmac("sha256", secret)
    .update(timestamp)
    .update(raw)
    .digest();
  const received = Buffer.from(signature, "base64");
  // Delayed legitimate retries are allowed; durable payment/event uniqueness handles replay.
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  );
}
