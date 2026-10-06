import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { loadModule } from "./helpers/load-module.mjs";
import { payoutDatabase, creator } from "./helpers/payout-db.mjs";
const config = await loadModule("src/lib/payouts/config.ts");
const provider = await loadModule("src/lib/payouts/provider.ts");
const refs = {
  sandbox: "xxmuayqfqnxewvkulsya",
  production: "tixeijvnvsmqsctecuac",
};
function configure(t, environment) {
  const values = {
    VERCEL_ENV: environment === "production" ? "production" : "preview",
    CASHFREE_ENV: environment,
    CASHFREE_PAYOUTS_ENV: environment,
    CASHFREE_PAYOUTS_ENABLED: "false",
    CHECKPOINT_PREVIEW_SUPABASE_REF: refs.sandbox,
    CHECKPOINT_PRODUCTION_SUPABASE_REF: refs.production,
    NEXT_PUBLIC_SUPABASE_URL: `https://${refs[environment]}.supabase.co`,
    SUPABASE_SERVICE_ROLE_KEY: "fixture-service",
    CASHFREE_PAYOUTS_CLIENT_ID: "sandbox-fixture-id",
    CASHFREE_PAYOUTS_CLIENT_SECRET: "sandbox-fixture-secret",
    CASHFREE_PAYOUTS_PRODUCTION_CLIENT_ID: "production-fixture-id",
    CASHFREE_PAYOUTS_PRODUCTION_CLIENT_SECRET: "production-fixture-secret",
  };
  const before = {};
  for (const k of Object.keys(values)) before[k] = process.env[k];
  Object.assign(process.env, values);
  t.after(() => {
    for (const [k, v] of Object.entries(before))
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  });
}
test("strict deployment/provider/database matrix and disjoint credential slots", (t) => {
  configure(t, "sandbox");
  assert.equal(
    config.payoutReconciliationConfig().clientId,
    "sandbox-fixture-id",
  );
  assert.throws(config.payoutConfig);
  process.env.CASHFREE_PAYOUTS_ENABLED = "true";
  assert.doesNotThrow(config.payoutConfig);
  for (const patch of [
    { CASHFREE_PAYOUTS_ENV: "production" },
    { VERCEL_ENV: "production" },
    {
      CHECKPOINT_PREVIEW_SUPABASE_REF: refs.production,
      NEXT_PUBLIC_SUPABASE_URL: `https://${refs.production}.supabase.co`,
    },
    { NEXT_PUBLIC_SUPABASE_URL: "https://wrong.supabase.co" },
    { VERCEL_ENV: "unknown" },
  ]) {
    const before = { ...process.env };
    Object.assign(process.env, patch);
    assert.throws(config.payoutConfig);
    assert.throws(config.payoutReconciliationConfig);
    Object.assign(process.env, before);
  }
  delete process.env.CASHFREE_PAYOUTS_CLIENT_SECRET;
  assert.throws(config.payoutReconciliationConfig); // Live slot cannot rescue Sandbox.
  configure(t, "production");
  assert.equal(
    config.payoutReconciliationConfig().clientId,
    "production-fixture-id",
  );
  assert.throws(config.payoutConfig);
  process.env.CASHFREE_PAYOUTS_ENABLED = "true";
  assert.doesNotThrow(config.payoutConfig);
  for (const patch of [
    { CASHFREE_PAYOUTS_ENV: "sandbox" },
    { CASHFREE_ENV: "sandbox" },
    {
      CHECKPOINT_PRODUCTION_SUPABASE_REF: refs.sandbox,
      NEXT_PUBLIC_SUPABASE_URL: `https://${refs.sandbox}.supabase.co`,
    },
    { NEXT_PUBLIC_SUPABASE_URL: "https://wrong.supabase.co" },
    { VERCEL_ENV: "preview" },
    { VERCEL_ENV: undefined },
  ]) {
    const before = { ...process.env };
    Object.assign(process.env, patch);
    assert.throws(config.payoutConfig);
    Object.assign(process.env, before);
  }
  delete process.env.CASHFREE_PAYOUTS_PRODUCTION_CLIENT_SECRET;
  assert.throws(config.payoutReconciliationConfig); // No generic fallback in Production.
});

for (const environment of ["sandbox", "production"])
  test(`${environment}: onboarding, one mocked transfer, signed reconciliation while disabled`, async (t) => {
    configure(t, environment);
    const f = await payoutDatabase(t);
    await f.identity("postgres");
    await f.db.query("update creator_payout_runtime set environment=$1", [
      environment,
    ]);
    await f.policy(1000);
    await f.method();
    let transferred;
    const calls = [];
    t.mock.method(globalThis, "fetch", async (url, options) => {
      assert.ok(
        url.startsWith(
          environment === "production"
            ? "https://api.cashfree.com/payout/"
            : "https://sandbox.cashfree.com/payout/",
        ),
      );
      assert.equal(options.headers["x-client-id"], environment + "-fixture-id");
      calls.push([url, options.method]);
      const body = options.body ? JSON.parse(options.body) : null;
      if (url.endsWith("/beneficiary"))
        return Response.json({
          beneficiary_id: body.beneficiary_id,
          beneficiary_status: "VERIFIED",
        });
      if (url.includes("/beneficiary?"))
        return Response.json({
          beneficiary_id: new URL(url).searchParams.get("beneficiary_id"),
          beneficiary_status: "VERIFIED",
        });
      if (options.method === "POST")
        transferred = {
          ...body,
          cf_transfer_id: "mock-transfer",
          status: "SUCCESS",
          status_code: "COMPLETED",
        };
      return Response.json(transferred);
    });
    const db = {
      ...f.rpc,
      from(table) {
        const filters = [];
        return {
          select() {
            return this;
          },
          eq(k, v) {
            filters.push([k, v]);
            return this;
          },
          single: async () => {
            assert.equal(table, "creator_payouts");
            const all = await f.db.query("select * from creator_payouts");
            return {
              data:
                all.rows.find((r) => filters.every(([k, v]) => r[k] === v)) ||
                null,
              error: null,
            };
          },
        };
      },
    };
    globalThis.phase3db = db;
    t.after(() => delete globalThis.phase3db);
    const stubs = {
      "@/utils/supabase/service":
        "export function createServiceClient(){return globalThis.phase3db}",
      "next/cache": "export function revalidatePath(){}",
      "@/lib/creators": `export async function requireCreator(){return {user:{id:'${creator}'}}}`,
    };
    const action = await loadModule(
      "src/app/creator/payouts/actions.ts",
      stubs,
    );
    const form = new FormData();
    form.set("name", "Fixture Person");
    form.set("account", "000011112222");
    form.set("ifsc", "TEST0000001");
    assert.ok((await action.onboardBeneficiary({}, form)).success);
    const b = await f.scalar(
      "select to_jsonb(b) value from creator_beneficiaries b",
    );
    assert.equal(b.environment, environment);
    assert.equal(b.masked_destination, "XXXX2222");
    assert.equal(b.bank_account_number, undefined);
    await provider.cashfreePayoutProvider.getBeneficiary(b.provider_id);
    const o = await f.order("creator-note", environment);
    await f.verify(o);
    const e = await f.earning(o);
    const p = await f.scalar("select reserve_creator_payout_v2($1,$2) value", [
      e.id,
      environment,
    ]);
    const service = await loadModule("src/lib/payouts/service.ts", stubs);
    await assert.rejects(service.submitReservedPayout(db, p.id));
    assert.equal(
      await f.scalar("select status value from creator_payouts where id=$1", [
        p.id,
      ]),
      "reserved",
    );
    process.env.CASHFREE_PAYOUTS_ENABLED = "true";
    const claimed = await Promise.all([
      service.submitReservedPayout(db, p.id),
      service.submitReservedPayout(db, p.id),
    ]);
    assert.deepEqual(claimed.sort(), [false, true]);
    assert.equal(
      calls.filter(
        ([url, method]) => url.endsWith("/transfers") && method === "POST",
      ).length,
      1,
    );
    process.env.CASHFREE_PAYOUTS_ENABLED = "false";
    await service.reconcilePayout(p.id);
    const webhook = await loadModule(
      "src/app/api/payouts/cashfree/webhook/route.ts",
      stubs,
    );
    const request = (data, secret = environment + "-fixture-secret") => {
      const raw = JSON.stringify({ type: "TRANSFER_SUCCESS", data });
      const timestamp = "1791240000000";
      return new Request("https://fixture.test/webhook", {
        method: "POST",
        body: raw,
        headers: {
          "x-webhook-timestamp": timestamp,
          "x-webhook-signature": createHmac("sha256", secret)
            .update(timestamp + raw)
            .digest("base64"),
        },
      });
    };
    assert.equal(
      (await webhook.POST(request(transferred, "wrong"))).status,
      401,
    );
    assert.equal((await webhook.POST(request(transferred))).status, 200);
    const count = await f.scalar(
      "select count(*)::integer value from creator_financial_events where kind='provider_transfer'",
    );
    assert.equal((await webhook.POST(request(transferred))).status, 200);
    assert.equal(
      await f.scalar(
        "select count(*)::integer value from creator_financial_events where kind='provider_transfer'",
      ),
      count,
    );
    assert.equal(
      (
        await webhook.POST(
          request({
            ...transferred,
            status: "PENDING",
            status_code: "PENDING",
          }),
        )
      ).status,
      200,
    );
    assert.equal(
      await f.scalar("select status value from creator_payouts where id=$1", [
        p.id,
      ]),
      "succeeded",
    );
    assert.equal(
      await f.scalar("select claim_creator_payout_v2($1,$2) value", [
        p.id,
        environment,
      ]),
      null,
    );
  });
