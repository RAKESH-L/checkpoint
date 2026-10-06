import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { loadModule } from "./helpers/load-module.mjs";
import { payoutDatabase, creator } from "./helpers/payout-db.mjs";

const config = await loadModule("src/lib/payouts/config.ts");
const validation = await loadModule("src/lib/payouts/validation.ts");
const provider = await loadModule("src/lib/payouts/provider.ts");
function configured(t) {
  const values = {
    CASHFREE_PAYOUTS_ENV: "sandbox",
    CASHFREE_ENV: "sandbox",
    CASHFREE_PAYOUTS_ENABLED: "true",
    CASHFREE_PAYOUTS_CLIENT_ID: "fixture-client",
    CASHFREE_PAYOUTS_CLIENT_SECRET: "fixture-secret",
    CHECKPOINT_PREVIEW_SUPABASE_REF: "xxmuayqfqnxewvkulsya",
    NEXT_PUBLIC_SUPABASE_URL: "https://xxmuayqfqnxewvkulsya.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "fixture-service",
    VERCEL_ENV: "preview",
  };
  const before = Object.fromEntries(
    Object.keys(values).map((key) => [key, process.env[key]]),
  );
  Object.assign(process.env, values);
  t.after(() => {
    for (const [key, value] of Object.entries(before))
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
  });
}
const payout = {
  id: "00000000-0000-4000-8000-000000000001",
  environment: "sandbox",
  transfer_reference: "cpp_00000000000040008000000000000001",
  beneficiary_reference: "cpb_fixture",
  amount_minor: 8267,
  provider_transfer_id: null,
};
const result = {
  transfer_id: payout.transfer_reference,
  cf_transfer_id: "12345",
  status: "RECEIVED",
  status_code: "RECEIVED",
  transfer_amount: 82.67,
  beneficiary_details: { beneficiary_id: payout.beneficiary_reference },
};

test("payout gates fail closed for Production, missing configuration and wrong database", (t) => {
  configured(t);
  assert.equal(config.payoutConfigStatus().enabled, true);
  for (const [key, value] of [
    ["CASHFREE_PAYOUTS_ENV", "production"],
    ["CASHFREE_ENV", "production"],
    ["VERCEL_ENV", "production"],
    ["CASHFREE_PAYOUTS_ENABLED", "false"],
    ["NEXT_PUBLIC_SUPABASE_URL", "https://wrong-project.supabase.co"],
    ["CASHFREE_PAYOUTS_CLIENT_SECRET", ""],
  ]) {
    const before = process.env[key];
    process.env[key] = value;
    assert.throws(config.payoutConfig);
    if (key === "CASHFREE_PAYOUTS_ENABLED")
      assert.doesNotThrow(config.payoutReconciliationConfig);
    else assert.throws(config.payoutReconciliationConfig);
    process.env[key] = before;
  }
});

test("execution stop blocks transfers but existing payouts reconcile through authenticated idempotent webhooks and status queries", async (t) => {
  configured(t);
  const f = await payoutDatabase(t);
  await f.policy();
  await f.method();
  await f.beneficiary();
  const o = await f.order();
  await f.verify(o);
  const p = await f.reserve(await f.earning(o));
  const db = {
    ...f.rpc,
    from() {
      const filters = [];
      return {
        select() {
          return this;
        },
        eq(key, value) {
          filters.push([key, value]);
          return this;
        },
        async single() {
          const current = await f.scalar(
            "select to_jsonb(p) value from creator_payouts p where id=$1",
            [p.id],
          );
          return {
            data: filters.every(([key, value]) => current[key] === value)
              ? current
              : null,
            error: null,
          };
        },
      };
    },
  };
  globalThis.stoppedPayoutFixture = db;
  const originalFetch = globalThis.fetch;
  t.after(() => {
    delete globalThis.stoppedPayoutFixture;
    globalThis.fetch = originalFetch;
  });
  const stubs = {
    "@/utils/supabase/service":
      "export const createServiceClient=()=>globalThis.stoppedPayoutFixture",
  };
  const service = await loadModule("src/lib/payouts/service.ts", stubs);
  const route = await loadModule(
    "src/app/api/payouts/cashfree/webhook/route.ts",
    stubs,
  );
  process.env.CASHFREE_PAYOUTS_ENABLED = "false";
  let requests = 0;
  const evidence = {
    ...result,
    transfer_id: p.transfer_reference,
    beneficiary_details: { beneficiary_id: p.beneficiary_reference },
  };
  globalThis.fetch = async (url, init) => {
    requests++;
    assert.equal(init.method, "GET");
    assert.equal(
      url,
      "https://sandbox.cashfree.com/payout/transfers?transfer_id=" +
        p.transfer_reference,
    );
    return Response.json(evidence);
  };
  await assert.rejects(service.executeCreatorEarning(p.earning_id));
  await assert.rejects(service.submitReservedPayout(db, p.id));
  assert.throws(() => provider.cashfreePayoutProvider.transfer(p));
  assert.equal(requests, 0);
  assert.equal(
    await f.scalar("select status value from creator_payouts where id=$1", [
      p.id,
    ]),
    "reserved",
  );
  // Model an already-submitted payout from before the operator stopped execution.
  await f.scalar("select claim_creator_payout($1) value", [p.id]);
  await service.reconcilePayout(p.id);
  assert.equal(requests, 1);
  const status = () =>
    f.scalar("select status value from creator_payouts where id=$1", [p.id]);
  assert.equal(await status(), "processing");
  const event = {
    type: "TRANSFER_ACKNOWLEDGED",
    data: { ...evidence, status: "SUCCESS", status_code: "COMPLETED" },
  };
  assert.equal((await route.POST(signedRequest(event, "invalid"))).status, 401);
  assert.equal(await status(), "processing");
  assert.equal((await route.POST(signedRequest(event))).status, 200);
  const count = () =>
    f.scalar(
      "select count(*) value from creator_financial_events where payout_id=$1",
      [p.id],
    );
  const once = await count();
  assert.equal((await route.POST(signedRequest(event))).status, 200);
  assert.equal(await count(), once);
  assert.equal(await status(), "succeeded");
  await service.reconcilePayout(p.id); // Older processing evidence cannot regress success.
  assert.equal(await status(), "succeeded");
  const failure = {
    type: "TRANSFER_FAILED",
    data: { ...evidence, status: "FAILED", status_code: "IMPS_MODE_FAIL" },
  };
  assert.equal((await route.POST(signedRequest(failure))).status, 200);
  assert.equal(await status(), "succeeded");
  const reversal = {
    type: "TRANSFER_REVERSED",
    data: {
      ...evidence,
      status: "REVERSED",
      status_code: "INVALID_ACCOUNT_FAIL",
    },
  };
  assert.equal((await route.POST(signedRequest(reversal))).status, 200);
  assert.equal(await status(), "reversed");
  assert.equal((await route.POST(signedRequest(event))).status, 200);
  assert.equal(await status(), "reversed");
  assert.equal(
    (await route.POST(signedRequest({ type: "LOW_BALANCE_ALERT", data: {} })))
      .status,
    200,
  );
});
test("beneficiary input rejects financial authority fields and never accepts browser creator identity", () => {
  const form = () => {
    const f = new FormData();
    f.set("name", "Fixture Person");
    f.set("account", "000011112222");
    f.set("ifsc", "TEST0000001");
    return f;
  };
  assert.equal(
    validation.beneficiaryInput(form()).beneficiary_instrument_details
      .bank_account_number,
    "000011112222",
  );
  for (const key of [
    "creator_id",
    "amount",
    "commission",
    "status",
    "provider_id",
  ]) {
    const f = form();
    f.set(key, "forged");
    assert.throws(() => validation.beneficiaryInput(f));
  }
  assert.throws(() => validation.payoutMethod("other"));
  assert.equal(validation.minorUnits("12.03"), 1203);
  for (const value of [1.001, "1e3", -1, Infinity])
    assert.throws(() => validation.minorUnits(value));
});
test("dedicated provider uses Sandbox V2 and persists only references; no retries on HTTP errors", async (t) => {
  configured(t);
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  let calls = 0;
  globalThis.fetch = async (url, init) => {
    calls++;
    assert.equal(url, "https://sandbox.cashfree.com/payout/transfers");
    assert.equal(init.headers["x-api-version"], "2024-01-01");
    const body = JSON.parse(init.body);
    assert.equal(body.transfer_amount, 82.67);
    assert.equal(body.transfer_id, payout.transfer_reference);
    assert.equal(
      body.beneficiary_details.beneficiary_id,
      payout.beneficiary_reference,
    );
    assert.equal(init.redirect, "error");
    return Response.json(result);
  };
  await provider.cashfreePayoutProvider.transfer(payout);
  assert.equal(calls, 1);
  globalThis.fetch = async () => {
    calls++;
    return new Response("sensitive-provider-detail", { status: 500 });
  };
  await assert.rejects(
    provider.cashfreePayoutProvider.transfer(payout),
    (error) => !error.message.includes("sensitive-provider-detail"),
  );
  assert.equal(calls, 2);
  assert.throws(() =>
    provider.cashfreePayoutProvider.transfer({
      ...payout,
      environment: "production",
    }),
  );
  assert.equal(calls, 2);
});
test("provider verification checks destination, amount, merchant and provider transfer identity", () => {
  provider.verifyTransfer(payout, result);
  for (const changed of [
    { transfer_id: "wrong" },
    { transfer_amount: 82.68 },
    { beneficiary_details: { beneficiary_id: "wrong" } },
    { cf_transfer_id: null },
    { status_code: "bank account secret text" },
  ])
    assert.throws(() =>
      provider.verifyTransfer(payout, { ...result, ...changed }),
    );
  assert.throws(() =>
    provider.verifyTransfer(
      { ...payout, provider_transfer_id: "other" },
      result,
    ),
  );
});
test("timeout and process restart cannot resubmit an uncertain transfer", async (t) => {
  configured(t);
  const f = await payoutDatabase(t);
  await f.policy();
  await f.method();
  await f.beneficiary();
  const o = await f.order();
  await f.verify(o);
  const p = await f.reserve(await f.earning(o));
  const service = await loadModule("src/lib/payouts/service.ts", {
    "@/utils/supabase/service":
      "export function createServiceClient(){throw Error('Unused')}",
  });
  let calls = 0;
  const timedOut = {
    async transfer() {
      calls++;
      throw new Error("timeout");
    },
  };
  await service.submitReservedPayout(f.rpc, p.id, timedOut);
  assert.equal(
    await f.scalar("select status value from creator_payouts where id=$1", [
      p.id,
    ]),
    "unknown",
  );
  await service.submitReservedPayout(f.rpc, p.id, timedOut);
  assert.equal(calls, 1);
  const recreated = await loadModule("src/lib/payouts/service.ts", {
    "@/utils/supabase/service":
      "export function createServiceClient(){throw Error('Restart fixture')}",
  });
  await recreated.submitReservedPayout(f.rpc, p.id, timedOut);
  assert.equal(calls, 1);
});

test("beneficiary setup with execution off still enforces configuration, PG terms and masked storage", async (t) => {
  configured(t);
  process.env.CASHFREE_PAYOUTS_ENABLED = "false";
  const f = await payoutDatabase(t);
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.beneficiaryActionFixture = {
    ...f.rpc,
    from() {
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        order() {
          return this;
        },
        limit() {
          return this;
        },
        async single() {
          return {
            data: await f.scalar(
              "select to_jsonb(b) value from creator_beneficiaries b where creator_id=$1 order by created_at desc limit 1",
              [creator],
            ),
            error: null,
          };
        },
      };
    },
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
    delete globalThis.beneficiaryActionFixture;
  });
  globalThis.fetch = async (url, init) => {
    calls++;
    assert.ok(
      url.startsWith("https://sandbox.cashfree.com/payout/beneficiary"),
    );
    if (init.method === "POST") {
      const body = JSON.parse(init.body);
      assert.equal(
        body.beneficiary_instrument_details.bank_account_number,
        "000011112222",
      );
      return Response.json({
        beneficiary_id: body.beneficiary_id,
        beneficiary_status: "VERIFIED",
      });
    }
    assert.equal(init.method, "GET");
    return Response.json({
      beneficiary_id: new URL(url).searchParams.get("beneficiary_id"),
      beneficiary_status: "VERIFIED",
    });
  };
  const actions = await loadModule("src/app/creator/payouts/actions.ts", {
    "@/lib/creators": `export async function requireCreator(){return {user:{id:'${creator}'}}}`,
    "@/utils/supabase/service":
      "export const createServiceClient=()=>globalThis.beneficiaryActionFixture",
    "next/cache": "export function revalidatePath(){}",
  });
  const form = new FormData();
  form.set("name", "Fixture Person");
  form.set("account", "000011112222");
  form.set("ifsc", "TEST0000001");
  await f.method("easy_split");
  assert.ok((await actions.onboardBeneficiary({}, form)).error);
  await f.identity("postgres");
  await f.db.query(
    "update creator_payout_profiles set payout_method='pg_payouts' where creator_id=$1",
    [creator],
  );
  await f.identity("service_role");
  assert.ok((await actions.onboardBeneficiary({}, form)).error);
  assert.equal(calls, 0); // PG chosen, but no PG terms accepted.
  await f.method("pg_payouts");
  for (const [key, value] of [
    ["CASHFREE_PAYOUTS_CLIENT_ID", ""],
    ["CASHFREE_PAYOUTS_CLIENT_SECRET", ""],
    ["CASHFREE_PAYOUTS_ENV", "production"],
    ["CASHFREE_ENV", "production"],
    ["VERCEL_ENV", "production"],
    ["NEXT_PUBLIC_SUPABASE_URL", "https://wrong-preview.supabase.co"],
  ]) {
    const before = process.env[key];
    process.env[key] = value;
    assert.ok((await actions.onboardBeneficiary({}, form)).error);
    process.env[key] = before;
  }
  assert.equal(calls, 0);
  assert.equal(
    Number(await f.scalar("select count(*) value from creator_beneficiaries")),
    0,
  );
  assert.ok((await actions.onboardBeneficiary({}, form)).success);
  assert.equal(calls, 1);
  assert.ok((await actions.refreshBeneficiary()).success);
  assert.equal(calls, 2);
  const stored = await f.scalar(
    "select to_jsonb(b) value from creator_beneficiaries b where creator_id=$1",
    [creator],
  );
  assert.equal(stored.masked_destination, "XXXX2222");
  assert.equal(stored.provider_status, "VERIFIED");
  assert.ok(!JSON.stringify(stored).includes("000011112222"));
  assert.ok(!JSON.stringify(stored).includes("Fixture Person"));
  assert.equal(
    Number(await f.scalar("select count(*) value from creator_payouts")),
    0,
  );
  assert.throws(() => provider.cashfreePayoutProvider.transfer(payout));
  assert.equal(calls, 2);
});

function signedRequest(body, secret = "fixture-secret", signatureOverride) {
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  const timestamp = "1800000000000";
  const signature =
    signatureOverride ??
    createHmac("sha256", secret)
      .update(timestamp + raw)
      .digest("base64");
  return new Request("https://fixture.test/api/payouts/cashfree/webhook", {
    method: "POST",
    headers: {
      "x-webhook-timestamp": timestamp,
      "x-webhook-signature": signature,
    },
    body: raw,
  });
}
test("payout webhook uses the Payouts client secret and rejects tampering before database access", async (t) => {
  configured(t);
  let recorded = 0;
  globalThis.payoutRouteFixture = {
    async record() {
      recorded++;
    },
    db: {
      from() {
        return {
          select() {
            return this;
          },
          eq() {
            return this;
          },
          async single() {
            return { data: payout };
          },
        };
      },
    },
  };
  t.after(() => {
    delete globalThis.payoutRouteFixture;
  });
  const route = await loadModule(
    "src/app/api/payouts/cashfree/webhook/route.ts",
    {
      "@/utils/supabase/service":
        "export const createServiceClient=()=>globalThis.payoutRouteFixture.db",
      "@/lib/payouts/service":
        "export const recordTransfer=(...args)=>globalThis.payoutRouteFixture.record(...args)",
    },
  );
  const event = { type: "TRANSFER_ACKNOWLEDGED", data: result };
  assert.equal(
    (await route.POST(signedRequest(event, "wrong-secret"))).status,
    401,
  );
  assert.equal(
    (await route.POST(signedRequest(event, undefined, "bad"))).status,
    401,
  );
  assert.equal(recorded, 0);
  assert.equal(
    (await route.POST(signedRequest({ type: "LOW_BALANCE_ALERT", data: {} })))
      .status,
    200,
  );
  assert.equal(recorded, 0);
  const spaced = JSON.stringify(event, null, 2);
  assert.equal((await route.POST(signedRequest(spaced))).status, 200);
  assert.equal(recorded, 1);
  const tampered = signedRequest(event);
  const altered = new Request(tampered.url, {
    method: "POST",
    headers: tampered.headers,
    body: spaced,
  });
  assert.equal((await route.POST(altered)).status, 401);
  for (const header of ["x-webhook-signature", "x-webhook-timestamp"]) {
    const missing = signedRequest(event);
    missing.headers.delete(header);
    assert.equal((await route.POST(missing)).status, 401);
  }
  assert.equal((await route.POST(signedRequest(event))).status, 200);
  assert.equal(recorded, 2);
  assert.equal(
    (await route.POST(signedRequest({ ...event, type: "UNKNOWN" }))).status,
    400,
  );
  assert.equal(
    (await route.POST(signedRequest("x".repeat(66000)))).status,
    413,
  );
});
test("refund webhook verifies raw signature and reconciles original payment before refunds", async (t) => {
  const calls = [];
  globalThis.refundFixture = calls;
  t.after(() => {
    delete globalThis.refundFixture;
  });
  const route = await loadModule(
    "src/app/api/payouts/cashfree/refunds/route.ts",
    {
      "@/lib/payouts/config":
        "export function requireFinanceEnvironment(){return 'sandbox'}",
      "@/lib/payments/config":
        "export const cashfreeConfig=()=>({secret:'refund-fixture'})",
      "@/lib/payments/service":
        "export const findOrder=async()=>({id:'order',environment:'sandbox'});export async function reconcile(){globalThis.refundFixture.push('payment')}",
      "@/lib/payouts/refunds":
        "export async function reconcileCreatorRefunds(){globalThis.refundFixture.push('refunds')}",
    },
  );
  const event = {
    type: "REFUND_STATUS_WEBHOOK",
    data: { refund: { order_id: "cp_s_00000000000040008000000000000001" } },
  };
  assert.equal((await route.POST(signedRequest(event, "wrong"))).status, 401);
  assert.deepEqual(calls, []);
  assert.equal(
    (await route.POST(signedRequest(event, "refund-fixture"))).status,
    200,
  );
  assert.deepEqual(calls, ["payment", "refunds"]);
});
test("refund reconciliation uses authoritative PG amount and excludes unverified payment attempts", async (t) => {
  const state = {
    refunds: [
      {
        order_id: "cp_s_fixture",
        cf_refund_id: "refund1",
        cf_payment_id: "payment1",
        refund_currency: "INR",
        refund_status: "SUCCESS",
        refund_amount: 25,
      },
    ],
    payment: { status: "SUCCESS" },
    writes: [],
  };
  globalThis.refundServiceFixture = state;
  t.after(() => {
    delete globalThis.refundServiceFixture;
  });
  const service = await loadModule("src/lib/payouts/refunds.ts", {
    "./config": "export function requireFinanceEnvironment(){return 'sandbox'}",
    "@/lib/payments/config":
      "export const cashfreeConfig=()=>({mode:'sandbox'})",
    "@/lib/payments/provider":
      "export const providerRequest=async()=>globalThis.refundServiceFixture.refunds",
    "./service":
      "export async function payoutRpc(db,name,args){globalThis.refundServiceFixture.writes.push(args)}",
    "@/utils/supabase/service":
      "export function createServiceClient(){return {from(table){return {select(){return this},eq(){return this},async maybeSingle(){return {data:table==='creator_earnings'?{cashfree_payment_id:'payment1'}:globalThis.refundServiceFixture.payment}}}}}}",
  });
  const order = {
    id: "order1",
    merchant_order_id: "cp_s_fixture",
    environment: "sandbox",
  };
  await service.reconcileCreatorRefunds(order);
  assert.equal(state.writes[0].p_gross, 2500);
  state.payment = { status: "FAILED" };
  await assert.rejects(service.reconcileCreatorRefunds(order));
  assert.equal(state.writes.length, 1);
  state.payment = { status: "SUCCESS" };
  state.refunds[0].cf_payment_id = "duplicate-payment-attempt";
  await service.reconcileCreatorRefunds(order);
  assert.equal(state.writes.length, 1);
  await assert.rejects(
    service.reconcileCreatorRefunds({ ...order, environment: "production" }),
  );
});
test("creator and admin actions check authorization before any provider or financial operation", async (t) => {
  configured(t);
  process.env.CASHFREE_PAYOUTS_ENABLED = "false";
  const deny =
    "export async function requireCreator(){throw Error('Forbidden')}";
  const creators = await loadModule("src/app/creator/payouts/actions.ts", {
    "@/lib/creators": deny,
    "next/cache": "export function revalidatePath(){}",
    "@/utils/supabase/service":
      "export function createServiceClient(){throw Error('Must not execute')}",
  });
  for (const fn of [
    creators.savePayoutMethod,
    creators.onboardBeneficiary,
    creators.refreshBeneficiary,
  ])
    await assert.rejects(fn({}, new FormData()), /Forbidden/);
  const admin = await loadModule("src/app/admin/payouts/actions.ts", {
    "@/lib/auth":
      "export async function requireAdmin(){throw Error('Forbidden')}",
    "next/cache": "export function revalidatePath(){}",
    "@/utils/supabase/service":
      "export function createServiceClient(){throw Error('Must not execute')}",
  });
  await assert.rejects(
    admin.manageCreatorPayout({}, new FormData()),
    /Forbidden/,
  );
});
