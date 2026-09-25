// Explicitly invoked sandbox smoke test. Creates one unpaid provider-only test
// order; no Supabase access, checkout, charge, webhook, or secret output.
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
if (process.env.CASHFREE_ENV !== "sandbox")
  throw new Error("Sandbox configuration required");
if (!process.env.CASHFREE_APP_ID || !process.env.CASHFREE_SECRET_KEY)
  throw new Error("Sandbox credentials missing");
const source = await readFile("src/lib/payments/config.ts", "utf8");
const version = source.match(/CASHFREE_API_VERSION = ["']([^"']+)/)?.[1];
if (!version) throw new Error("API version unavailable");
const headers = {
  "Content-Type": "application/json",
  "x-api-version": version,
  "x-client-id": process.env.CASHFREE_APP_ID,
  "x-client-secret": process.env.CASHFREE_SECRET_KEY,
};
async function call(path, body) {
  const response = await fetch("https://sandbox.cashfree.com/pg" + path, {
    method: body ? "POST" : "GET",
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
    redirect: "error",
  });
  if (!response.ok) {
    console.log(
      JSON.stringify({
        endpoint: path.split("/").slice(0, 2).join("/"),
        httpStatus: response.status,
      }),
    );
    await response.body?.cancel();
    process.exit(1);
  }
  return response.json();
}
const methods = await call("/eligibility/payment_methods", {
  queries: { amount: 25 },
});
console.log(
  JSON.stringify({
    apiVersion: version,
    eligibleMethods: Array.isArray(methods)
      ? methods.filter((m) => m.eligibility).map((m) => m.entity_value)
      : [],
  }),
);
const id = "cp_probe_" + randomUUID().replaceAll("-", "");
const order = await call("/orders", {
  order_id: id,
  order_amount: 25,
  order_currency: "INR",
  order_expiry_time: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
  customer_details: {
    customer_id: "checkpoint_sandbox_probe",
    customer_email: "sandbox-probe@example.invalid",
    customer_phone: "9876543210",
  },
});
const fetched = await call("/orders/" + encodeURIComponent(id));
console.log(
  JSON.stringify({
    sandboxOrderCreated: order.order_id === id,
    sessionReturned: typeof order.payment_session_id === "string",
    serverFetchVerified:
      fetched.order_id === id &&
      fetched.order_amount === 25 &&
      fetched.order_currency === "INR",
    status: fetched.order_status,
    charged: false,
  }),
);
