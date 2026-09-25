import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { build } from "esbuild";
const merchant = "cp_s_" + "a".repeat(32);
const order = {
  id: "00000000-0000-4000-8000-000000000001",
  user_id: "customer",
  merchant_order_id: merchant,
  note_slug: "test-note",
  amount: 65,
  environment: "sandbox",
  status: "pending",
  cashfree_order_id: null,
};
const config = {
  mode: "sandbox",
  siteUrl: "https://test.example",
  secret: "route-fixture-secret",
};
const stubs = {
  "server-only": "",
  "@/lib/auth":
    "export const getViewer=async()=>globalThis.paymentFixture.viewer;",
  "@/utils/supabase/server":
    "export const createClient=async()=>globalThis.paymentFixture.db;",
  "@/utils/supabase/service":
    "export const createServiceClient=()=>globalThis.paymentFixture.db;",
  "@/lib/payments/config":
    "export const cashfreeConfig=()=>globalThis.paymentFixture.config;export const paymentEnvironment=()=>globalThis.paymentFixture.config.mode;",
  "@/lib/payments/provider": `export { cartOriginalPrice } from "@/lib/payments/provider.ts";
    export const openProviderOrder=async(order,phone,prices)=>{globalThis.paymentFixture.providerCalls.push({order,phone,prices});return globalThis.paymentFixture.provider;};`,
  "@/lib/payments/service":
    'export const findOrder=async()=>globalThis.paymentFixture.order;export const reconcile=async()=>{globalThis.paymentFixture.reconciliations++;return "paid";};',
};
async function route(file) {
  const result = await build({
    entryPoints: [file],
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    plugins: [
      {
        name: "route-fixtures",
        setup(b) {
          b.onResolve({ filter: /.*/ }, (a) =>
            Object.hasOwn(stubs, a.path)
              ? { path: a.path, namespace: "mock" }
              : null,
          );
          b.onLoad({ filter: /.*/, namespace: "mock" }, (a) => ({
            contents: stubs[a.path],
            loader: "js",
            resolveDir: process.cwd(),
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
const create = await route(
  "src/app/api/payments/cashfree/create-order/route.ts",
);
const status = await route("src/app/api/payments/cashfree/status/route.ts");
const webhook = await route("src/app/api/payments/cashfree/webhook/route.ts");
const download = await route("src/app/api/library/[note]/download/route.ts");
let f;
beforeEach(() => {
  f = globalThis.paymentFixture = {
    viewer: {
      user: { id: "customer", email: "customer@example.test" },
      isAdmin: false,
    },
    config,
    order: { ...order },
    provider: {
      cf_order_id: "cf1",
      order_status: "ACTIVE",
      payment_session_id: "session-test",
    },
    providerCalls: [],
    reconciliations: 0,
    owned: false,
    calls: [],
    rpcError: null,
  };
  f.db = {
    from(table) {
      const call = { table, filters: {} };
      f.calls.push(call);
      const chain = {
        select(fields) {
          call.fields = fields;
          return this;
        },
        eq(k, v) {
          call.filters[k] = v;
          return this;
        },
        is() {
          return this;
        },
        update(data) {
          call.update = data;
          return this;
        },
        maybeSingle() {
          return Promise.resolve({
            data:
              table === "purchases"
                ? f.owned
                  ? { id: "purchase" }
                  : null
                : {
                    pdf_path: "owner/private.pdf",
                    original_price: f.prices?.original_price ?? f.order.amount,
                    discounted_price:
                      f.prices?.discounted_price ?? f.order.amount,
                  },
            error: table === "notes" ? (f.noteError ?? null) : null,
          });
        },
        then(resolve) {
          return Promise.resolve({ data: null, error: null }).then(resolve);
        },
      };
      return chain;
    },
    async rpc(name, args) {
      f.calls.push({ rpc: name, args });
      return {
        data: name === "reserve_payment_order" ? f.order : true,
        error: f.rpcError,
      };
    },
    storage: {
      from(bucket) {
        return {
          async createSignedUrl(path, expiry, options) {
            f.calls.push({ bucket, path, expiry, options });
            return {
              data: {
                signedUrl:
                  "https://storage.example/signed/test?token=temporary",
              },
              error: null,
            };
          },
        };
      },
    },
  };
});
function createRequest(
  body = { note_slug: "test-note", phone: "9876543210" },
  origin = "https://test.example",
) {
  return new Request(
    "https://test.example/api/payments/cashfree/create-order",
    {
      method: "POST",
      headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}
test("anonymous create-order rejected before provider access", async () => {
  f.viewer = null;
  assert.equal((await create.POST(createRequest())).status, 401);
  assert.equal(f.providerCalls.length, 0);
});
test("browser price and cross-site requests rejected", async () => {
  assert.equal(
    (
      await create.POST(
        createRequest({
          note_slug: "test-note",
          phone: "9876543210",
          price: 1,
        }),
      )
    ).status,
    400,
  );
  assert.equal(
    (await create.POST(createRequest(undefined, "https://evil.example")))
      .status,
    403,
  );
  assert.equal(f.providerCalls.length, 0);
});

test("server create-order rejects a reserved amount below INR 1 and accepts INR 1", async () => {
  for (const amount of [0.01, 0.99]) {
    f.order.amount = amount;
    const response = await create.POST(createRequest());
    assert.equal(response.status, 409);
    assert.match((await response.json()).error, /at least ₹1.00/);
  }
  assert.equal(f.providerCalls.length, 0);
  f.order.amount = 1;
  assert.equal((await create.POST(createRequest())).status, 200);
  assert.equal(f.providerCalls.length, 1);
  assert.ok(!f.calls.some((call) => call.rpc === "claim_payment_check"));
});
test("checkout uses reserved DB amount and returns only safe session metadata", async () => {
  const result = await create.POST(createRequest());
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), {
    order_id: merchant,
    payment_session_id: "session-test",
    mode: "sandbox",
  });
  assert.equal(f.providerCalls[0].order.amount, 65);
  assert.equal(
    f.calls.find((c) => c.rpc === "reserve_payment_order").args.p_user,
    "customer",
  );
  assert.ok(!f.calls.some((c) => JSON.stringify(c).includes("9876543210")));
});
test("already purchased bypasses provider and unavailable products fail closed", async () => {
  f.owned = true;
  assert.deepEqual(await (await create.POST(createRequest())).json(), {
    purchased: true,
  });
  assert.equal(f.providerCalls.length, 0);
  f.owned = false;
  f.rpcError = { code: "P0002" };
  assert.equal((await create.POST(createRequest())).status, 409);
  assert.equal(f.providerCalls.length, 0);
});
test("only owner/admin may reconcile a status; client success query ignored", async () => {
  const request = () =>
    new Request(
      "https://test.example/api/payments/cashfree/status?order_id=" +
        merchant +
        "&success=true",
    );
  f.viewer = null;
  assert.equal((await status.GET(request())).status, 401);
  f.viewer = { user: { id: "other" }, isAdmin: false };
  assert.equal((await status.GET(request())).status, 404);
  assert.equal(f.reconciliations, 0);
  f.viewer.isAdmin = true;
  assert.equal((await status.GET(request())).status, 200);
  assert.equal(f.reconciliations, 1);
});
function hook(raw, signature) {
  return new Request("https://test.example/api/payments/cashfree/webhook", {
    method: "POST",
    headers: {
      "x-webhook-timestamp": "1770000000000",
      ...(signature ? { "x-webhook-signature": signature } : {}),
    },
    body: raw,
  });
}
test("webhook missing/invalid signature denied; valid signature triggers authoritative reconcile", async () => {
  const raw = JSON.stringify({
    type: "PAYMENT_SUCCESS_WEBHOOK",
    data: {
      order: { order_id: merchant },
      payment: { payment_status: "SUCCESS" },
    },
  });
  assert.equal((await webhook.POST(hook(raw))).status, 401);
  assert.equal((await webhook.POST(hook(raw, "invalid"))).status, 401);
  assert.equal(f.reconciliations, 0);
  const signature = createHmac("sha256", config.secret)
    .update("1770000000000" + raw)
    .digest("base64");
  assert.equal((await webhook.POST(hook(raw, signature))).status, 200);
  assert.equal(f.reconciliations, 1);
});
test("unsigned/non-purchasers never receive private PDF links", async () => {
  const req = new Request(
    "https://test.example/api/library/test-note/download",
  );
  const params = { params: Promise.resolve({ note: "test-note" }) };
  f.viewer = null;
  assert.equal((await download.GET(req, params)).status, 401);
  f.viewer = { user: { id: "customer" }, isAdmin: false };
  assert.equal((await download.GET(req, params)).status, 403);
  assert.ok(!f.calls.some((c) => c.expiry));
});
test("purchaser gets a noncached three-minute signed URL, never stored", async () => {
  f.owned = true;
  const response = await download.GET(
    new Request(
      "https://test.example/api/library/test-note/download?download=1",
    ),
    { params: Promise.resolve({ note: "test-note" }) },
  );
  assert.equal(response.status, 302);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  const signed = f.calls.find((c) => c.expiry);
  assert.equal(signed.expiry, 180);
  assert.equal(signed.bucket, "notes-pdfs");
  assert.equal(signed.options.download, true);
  assert.ok(!f.calls.some((c) => c.update));
  const lookup = f.calls.find((c) => c.table === "purchases");
  assert.equal(lookup.filters.user_id, "customer");
  assert.equal(lookup.filters.environment, "sandbox");
  assert.equal(lookup.filters["orders.status"], "paid");
});

test("paid purchaser can open PDF inline without forcing a download", async () => {
  f.owned = true;
  const response = await download.GET(
    new Request("https://test.example/api/library/test-note/download"),
    { params: Promise.resolve({ note: "test-note" }) },
  );
  assert.equal(response.status, 302);
  const signed = f.calls.find((c) => c.expiry);
  assert.equal(signed.bucket, "notes-pdfs");
  assert.equal(signed.path, "owner/private.pdf");
  assert.equal(signed.expiry, 180);
  assert.equal(signed.options.download, false);
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
});

test("metadata permission failure is not misreported as a missing PDF or exposed", async () => {
  f.owned = true;
  f.noteError = { code: "42501", message: "permission denied for table notes" };
  const response = await download.GET(
    new Request("https://test.example/api/library/test-note/download"),
    { params: Promise.resolve({ note: "test-note" }) },
  );
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    error: "PDF access is temporarily unavailable. Please contact support.",
  });
  assert.ok(!f.calls.some((c) => c.expiry));
});

test("checkout reads original and discounted prices on server without changing reserved amount", async () => {
  f.order.amount = 28.99;
  f.prices = { original_price: 39, discounted_price: 28.99 };
  assert.equal((await create.POST(createRequest())).status, 200);
  assert.equal(f.providerCalls[0].order.amount, 28.99);
  assert.deepEqual(f.providerCalls[0].prices, f.prices);
  const read = f.calls.find((c) => c.table === "notes");
  assert.equal(read.fields, "original_price,discounted_price");
  assert.deepEqual(read.filters, { slug: "test-note", published: true });
});
test("changed note price cannot alter the reserved payable or open a misleading cart", async () => {
  f.order.amount = 28.99;
  f.prices = { original_price: 39, discounted_price: 30 };
  assert.equal((await create.POST(createRequest())).status, 409);
  assert.equal(f.providerCalls.length, 0);
  assert.equal(f.order.amount, 28.99);
});
test("existing provider order reopens without changing its cart or requiring current note prices", async () => {
  f.order.cashfree_order_id = "cf1";
  f.noteError = { code: "fixture" };
  assert.equal((await create.POST(createRequest())).status, 200);
  assert.equal(
    f.calls.some((c) => c.table === "notes"),
    false,
  );
  assert.equal(f.providerCalls[0].prices, undefined);
});
