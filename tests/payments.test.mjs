import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { build } from "esbuild";
async function load(file, stubs = {}) {
  const result = await build({
    entryPoints: [file],
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    plugins: [
      {
        name: "server-only-stub",
        setup(b) {
          b.onResolve({ filter: /.*/ }, (a) =>
            Object.hasOwn(stubs, a.path)
              ? { path: a.path, namespace: "mock" }
              : null,
          );
          b.onLoad({ filter: /.*/, namespace: "mock" }, (a) => ({
            contents: stubs[a.path],
            loader: "js",
          }));
          b.onResolve({ filter: /^server-only$/ }, () => ({
            path: "empty",
            namespace: "stub",
          }));
          b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
            contents: "",
          }));
        },
      },
    ],
  });
  return import(
    "data:text/javascript;base64," +
      Buffer.from(result.outputFiles[0].text).toString("base64")
  );
}
const validation = await load("src/lib/payments/validation.ts");
const { verifyWebhook } = await load("src/lib/payments/signature.ts");
const { verifiedPayment } = await load("src/lib/payments/provider.ts");
const { paymentConfigStatus } = await load("src/lib/payments/config.ts");
const { limitedBody, requireSameOrigin } = await load(
  "src/lib/payments/http.ts",
);
test("checkout rejects client prices, malformed notes and phone numbers", () => {
  assert.deepEqual(
    validation.checkoutInput({
      note_slug: "test-note",
      phone: "+91 9876543210",
    }),
    { note_slug: "test-note", phone: "9876543210" },
  );
  for (const input of [
    {
      note_slug: "test-note",
      phone: "9876543210",
      original_price: 39,
      discounted_price: 28.99,
      discount: 10.01,
      total: 28.99,
    },
    { note_slug: "../secret", phone: "9876543210" },
    { note_slug: "test-note", phone: "123" },
    null,
  ])
    assert.throws(() => validation.checkoutInput(input));
});
test("money enforces INR 1 minimum in exact minor units", () => {
  assert.equal(validation.moneyMinor("25.05"), 2505);
  assert.equal(validation.moneyMinor("1.00"), 100);
  assert.equal(validation.moneyMinor(1), 100);
  for (const value of [0, -1, 0.01, "0.99", "NaN", "1.001", Infinity, "1e3"])
    assert.throws(() => validation.moneyMinor(value));
});

test("Create Order sends the exact persisted expiry and rejects sub-rupee amounts before fetch", async () => {
  const { openProviderOrder } = await load("src/lib/payments/provider.ts", {
    "./config":
      'export const CASHFREE_API_VERSION="2026-01-01";export const cashfreeConfig=()=>({mode:"sandbox",baseUrl:"https://sandbox.cashfree.com/pg",siteUrl:"https://test.example",appId:"fixture",secret:"fixture"});',
  });
  const originalFetch = globalThis.fetch;
  const calls = [];
  const localOrder = {
    ...order,
    id: "00000000-0000-4000-8000-000000000001",
    cashfree_order_id: null,
    amount: "28.99",
    created_at: "2026-09-21T10:00:00.123456+00:00",
    expires_at: "2026-09-21T10:30:00.123456+00:00",
    customer_email: "test@example.test",
    customer_name: null,
  };
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return Response.json({
      ...provider,
      order_amount: 28.99,
      order_status: "ACTIVE",
      payment_session_id: "fixture-session",
    });
  };
  try {
    await openProviderOrder(localOrder, "9876543210", {
      original_price: "39.00",
      discounted_price: "28.99",
    });
    const body = JSON.parse(calls[0].options.body);
    assert.equal(calls[0].url, "https://sandbox.cashfree.com/pg/orders");
    assert.equal(calls[0].options.headers["x-idempotency-key"], localOrder.id);
    assert.equal(body.order_expiry_time, localOrder.expires_at);
    assert.equal(
      Date.parse(body.order_expiry_time) - Date.parse(localOrder.created_at),
      30 * 60 * 1000,
    );
    assert.equal(body.order_amount, 28.99);
    assert.deepEqual(body.cart_details, {
      cart_name: "Checkpoint",
      cart_items: [
        {
          item_id: localOrder.note_slug,
          item_name: localOrder.note_title,
          item_original_unit_price: 39,
          item_discounted_unit_price: 28.99,
          item_currency: "INR",
          item_quantity: 1,
        },
      ],
    });
    const item = body.cart_details.cart_items[0];
    assert.equal(
      validation.moneyMinor(item.item_original_unit_price) -
        validation.moneyMinor(item.item_discounted_unit_price),
      1001,
    );
    assert.equal(calls[0].options.headers["x-api-version"], "2026-01-01");
    assert.equal(
      item.item_discounted_unit_price * item.item_quantity,
      body.order_amount,
    );
    for (const amount of [0.01, 0.99])
      await assert.rejects(() =>
        openProviderOrder({ ...localOrder, amount }, "9876543210"),
      );
    assert.equal(calls.length, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
test("login return URL allowlist prevents external redirects", () => {
  for (const path of [
    "/notes/test-note?checkout=1",
    "/library",
    "/payment/status?order_id=cp_s_" + "a".repeat(32),
  ])
    assert.equal(validation.safeReturnTo(path), path);
  for (const path of [
    "//evil.test",
    "https://evil.test",
    "/\\evil.test",
    "/notes/test?next=https://evil.test",
    "/%2f%2fevil.test",
  ])
    assert.equal(validation.safeReturnTo(path), null);
});
test("webhook signature authenticates original bytes and timestamp", () => {
  const body = Buffer.from('{"amount":25.00}');
  const timestamp = "1770000000000";
  const secret = "unit-test-only";
  const signature = createHmac("sha256", secret)
    .update(timestamp)
    .update(body)
    .digest("base64");
  assert.equal(verifyWebhook(body, timestamp, signature, secret), true);
  for (const [raw, time, sig] of [
    [Buffer.from('{"amount":25}'), timestamp, signature],
    [body, null, signature],
    [body, timestamp, null],
    [body, timestamp, "invalid"],
    [body, timestamp + "1", signature],
  ])
    assert.equal(verifyWebhook(raw, time, sig, secret), false);
});
const order = {
  merchant_order_id: "cp_s_" + "a".repeat(32),
  user_id: "customer",
  note_slug: "test-note",
  note_title: "Test note",
  cashfree_order_id: "cf1",
  amount: "25.00",
};
const provider = {
  order_id: order.merchant_order_id,
  cf_order_id: "cf1",
  order_amount: 25,
  order_currency: "INR",
  order_status: "PAID",
  customer_details: { customer_id: "customer" },
};
const payment = {
  order_id: order.merchant_order_id,
  cf_payment_id: "pay1",
  payment_amount: 25,
  payment_currency: "INR",
  payment_status: "SUCCESS",
};
test("fulfillment requires matching provider order, amount, currency, customer and success", () => {
  assert.equal(verifiedPayment(order, provider, [payment]), payment);
  for (const patch of [
    { order_id: "wrong" },
    { order_amount: 1 },
    { order_currency: "USD" },
    { cf_order_id: "other" },
    { customer_details: { customer_id: "other" } },
    { order_status: "ACTIVE" },
  ])
    assert.throws(() =>
      verifiedPayment(order, { ...provider, ...patch }, [payment]),
    );
  for (const patch of [
    { order_id: "wrong" },
    { payment_amount: 1 },
    { payment_currency: "USD" },
  ])
    assert.throws(() =>
      verifiedPayment(order, provider, [{ ...payment, ...patch }]),
    );
  assert.throws(() => verifiedPayment(order, provider, []));
});
test("success wins over stale failed attempts", () => {
  assert.equal(
    verifiedPayment(order, provider, [
      payment,
      { ...payment, cf_payment_id: "pay2", payment_status: "FAILED" },
    ]).payment_status,
    "SUCCESS",
  );
  assert.equal(
    verifiedPayment(order, { ...provider, order_status: "ACTIVE" }, [
      { ...payment, payment_status: "PENDING" },
    ]).payment_status,
    "PENDING",
  );
});
test("configuration fails closed without explicit valid environment/HTTPS origin", () => {
  const names = [
    "CASHFREE_ENV",
    "CASHFREE_APP_ID",
    "CASHFREE_SECRET_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "CASHFREE_SITE_URL",
    "CASHFREE_PRODUCTION_ENABLED",
  ];
  const before = Object.fromEntries(names.map((n) => [n, process.env[n]]));
  try {
    for (const name of names) delete process.env[name];
    assert.equal(paymentConfigStatus().enabled, false);
    Object.assign(process.env, {
      CASHFREE_APP_ID: "test",
      CASHFREE_SECRET_KEY: "test",
      SUPABASE_SERVICE_ROLE_KEY: "test",
      CASHFREE_SITE_URL: "https://test.example",
      CASHFREE_ENV: "sandbox",
    });
    assert.equal(paymentConfigStatus().enabled, true);
    process.env.CASHFREE_ENV = "production";
    assert.equal(paymentConfigStatus().enabled, false);
    process.env.CASHFREE_PRODUCTION_ENABLED = "false";
    assert.equal(paymentConfigStatus().enabled, false);
    process.env.CASHFREE_PRODUCTION_ENABLED = "true";
    assert.equal(paymentConfigStatus().enabled, true);
    process.env.CASHFREE_SITE_URL = "http://localhost:3000";
    assert.equal(paymentConfigStatus().enabled, false);
  } finally {
    for (const name of names)
      if (before[name] === undefined) delete process.env[name];
      else process.env[name] = before[name];
  }
});
test("bounded body reader and strict same-origin JSON checkout", async () => {
  const req = new Request("https://test.example", {
    method: "POST",
    headers: {
      origin: "https://test.example",
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  requireSameOrigin(req, "https://test.example");
  assert.equal((await limitedBody(req)).toString(), "{}");
  assert.throws(() =>
    requireSameOrigin(
      new Request("https://test.example", { method: "POST" }),
      "https://test.example",
    ),
  );
  await assert.rejects(() =>
    limitedBody(
      new Request("https://test.example", { method: "POST", body: "12345" }),
      4,
    ),
  );
});

test("cart metadata uses validated server prices and preserves existing provider orders", async () => {
  const { cartOriginalPrice, openProviderOrder } = await load(
    "src/lib/payments/provider.ts",
    {
      "./config":
        'export const CASHFREE_API_VERSION="2026-01-01";export const cashfreeConfig=()=>({mode:"sandbox",baseUrl:"https://sandbox.cashfree.com/pg",siteUrl:"https://test.example",appId:"fixture",secret:"fixture"});',
    },
  );
  const reserved = { ...order, amount: "28.99" };
  assert.equal(
    cartOriginalPrice(reserved, {
      original_price: 39,
      discounted_price: 28.99,
    }),
    39,
  );
  assert.equal(
    cartOriginalPrice(reserved, {
      original_price: 28.99,
      discounted_price: 28.99,
    }),
    28.99,
  );
  for (const prices of [
    undefined,
    { original_price: 0, discounted_price: 28.99 },
    { original_price: 20, discounted_price: 28.99 },
    { original_price: 39, discounted_price: 30 },
  ])
    assert.throws(() => cartOriginalPrice(reserved, prices));
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return Response.json({ ...provider, order_amount: 28.99 });
  };
  try {
    await openProviderOrder(
      { ...reserved, cashfree_order_id: provider.cf_order_id },
      "9876543210",
    );
    assert.equal(calls.length, 1);
    assert.equal(calls[0].options.method, "GET");
    assert.equal(calls[0].options.body, undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
