import { test } from "node:test";
import assert from "node:assert/strict";
import { payoutDatabase, admin, creator, other } from "./helpers/payout-db.mjs";
import { loadModule } from "./helpers/load-module.mjs";
import { readFile } from "node:fs/promises";

test("migration preserves historical verified obligations without guessing a historical commission", async (t) => {
  const f = await payoutDatabase(t, { beforePhase2: true });
  const o = await f.order();
  await f.verify(o);
  await f.identity("postgres");
  await f.db.exec(
    await readFile("supabase/migrations/009_creator_payouts_pg.sql", "utf8"),
  );
  const e = await f.earning(o);
  assert.equal(e.cashfree_payment_id, "payment_" + o.id);
  assert.equal(e.status, "calculation_pending");
  assert.equal(e.hold_reason, "historical_policy_review");
  assert.equal(e.creator_minor, null);
  await f.policy();
  await f.verify(o);
  assert.equal((await f.earning(o)).creator_minor, null);
  assert.equal(
    Number(await f.scalar("select count(*) value from creator_earnings")),
    1,
  );
  assert.equal(
    Number(
      await f.scalar("select count(*) value from purchases where order_id=$1", [
        o.id,
      ]),
    ),
    1,
  );
});

test("creator finance: verified obligations, policy, authorization and atomic claims", async (t) => {
  const f = await payoutDatabase(t);
  const {
    db,
    scalar,
    identity,
    order,
    verify,
    earning,
    policy,
    method,
    beneficiary,
    reserve,
    transfer,
  } = f;
  let pending;
  await t.test(
    "admin note generates no earning; missing policy preserves entitlement and one uncalculated earning",
    async () => {
      const adminOrder = await order("admin-note");
      await verify(adminOrder);
      assert.equal(await earning(adminOrder), undefined);
      const o = await order();
      await Promise.all([
        verify(o, "webhook"),
        verify(o, "poll"),
        verify(o, "webhook"),
      ]);
      pending = await earning(o);
      assert.equal(pending.status, "calculation_pending");
      assert.equal(pending.creator_minor, null);
      assert.equal(
        Number(
          await scalar(
            "select count(*) value from creator_earnings where order_id=$1",
            [o.id],
          ),
        ),
        1,
      );
      assert.equal(
        Number(
          await scalar(
            "select count(*) value from purchases where order_id=$1",
            [o.id],
          ),
        ),
        1,
      );
      assert.equal(await reserve(pending), null);
    },
  );
  await t.test(
    "commission changes never silently recalculate; explicit reconciliation is audited",
    async () => {
      await policy();
      assert.equal(
        (
          await scalar(
            "select to_jsonb(e) value from creator_earnings e where id=$1",
            [pending.id],
          )
        ).creator_minor,
        null,
      );
      await identity("authenticated", admin);
      await db.query(
        "select reconcile_creator_calculation($1,'Reviewed missing policy')",
        [pending.id],
      );
      await assert.rejects(
        db.query(
          "select reconcile_creator_calculation($1,'Do not recalculate')",
          [pending.id],
        ),
      );
      await identity("service_role");
      const e = await scalar(
        "select to_jsonb(e) value from creator_earnings e where id=$1",
        [pending.id],
      );
      assert.equal(
        Number(e.creator_minor) + Number(e.platform_minor),
        Number(e.gross_minor),
      );
      await policy(2111);
      assert.equal(
        Number(
          await scalar(
            "select commission_bps value from creator_earnings where id=$1",
            [e.id],
          ),
        ),
        1733,
      );
    },
  );
  await t.test(
    "terms version and identity required; Easy Split stores preference without provider operations",
    async () => {
      await identity("authenticated", creator);
      for (const [version, accept] of [
        ["old", true],
        ["2026-09-28-v1", false],
      ])
        await assert.rejects(
          db.query("select save_payout_method('pg_payouts',$1,$2)", [
            version,
            accept,
          ]),
        );
      await method("easy_split");
      const o = await order();
      await verify(o);
      const e = await earning(o);
      assert.notEqual(e.creator_minor, null);
      assert.equal(await reserve(e), null);
      assert.equal(
        await scalar(
          "select hold_reason value from creator_earnings where id=$1",
          [e.id],
        ),
        "easy_split_pending",
      );
      assert.equal(
        Number(
          await scalar(
            "select count(*) value from creator_payout_terms where payout_method='easy_split'",
          ),
        ),
        1,
      );
      assert.equal(
        Number(
          await scalar("select count(*) value from creator_beneficiaries"),
        ),
        0,
      );
    },
  );
  await t.test(
    "onboarding and hold policy gates preserve the earning",
    async () => {
      await method();
      await policy(1733, null);
      const o = await order();
      await verify(o);
      const e = await earning(o);
      assert.equal(await reserve(e), null);
      assert.equal(
        await scalar(
          "select hold_reason value from creator_earnings where id=$1",
          [e.id],
        ),
        "hold_policy_missing",
      );
      await policy();
      assert.equal(await reserve(e), null);
      const b = await scalar(
        "select begin_creator_beneficiary($1,'5678') value",
        [creator],
      );
      await db.query("select record_creator_beneficiary($1,'INITIATED')", [
        b.id,
      ]);
      assert.equal(await reserve(e), null);
      await assert.rejects(
        db.query("select begin_creator_beneficiary($1,'4321')", [creator]),
      );
      await db.query("select record_creator_beneficiary($1,'VERIFIED')", [
        b.id,
      ]);
      await policy(1733, 86400);
      assert.equal(await reserve(e), null);
      await policy();
    },
  );
  await t.test(
    "concurrent reservations and two workers produce one provider attempt; webhook wins response race",
    async () => {
      const o = await order();
      await verify(o);
      const e = await earning(o);
      const reservations = await Promise.all([reserve(e), reserve(e)]);
      assert.equal(reservations.filter(Boolean).length, 1);
      const p = reservations.find(Boolean);
      const service = await loadModule("src/lib/payouts/service.ts", {
        "./config":
          "export function payoutConfig(){return {environment:'sandbox'}}; export const payoutReconciliationConfig=payoutConfig",
        "@/utils/supabase/service":
          "export function createServiceClient(){throw Error('Not used')}",
      });
      let calls = 0;
      const provider = {
        async transfer(actual) {
          calls++;
          await transfer(p, "SUCCESS", "COMPLETED", "webhook-before-response");
          return {
            transfer_id: actual.transfer_reference,
            cf_transfer_id: "cf_" + p.id,
            status: "RECEIVED",
            status_code: "RECEIVED",
            transfer_amount: Number(actual.amount_minor) / 100,
            beneficiary_details: {
              beneficiary_id: actual.beneficiary_reference,
            },
          };
        },
      };
      await Promise.all([
        service.submitReservedPayout(f.rpc, p.id, provider),
        service.submitReservedPayout(f.rpc, p.id, provider),
      ]);
      assert.equal(calls, 1);
      assert.equal(
        await scalar("select status value from creator_payouts where id=$1", [
          p.id,
        ]),
        "succeeded",
      );
      await transfer(p, "PENDING");
      await transfer(p, "FAILED");
      await transfer(p, "SUCCESS", "COMPLETED", "webhook-before-response");
      assert.equal(
        await scalar("select status value from creator_payouts where id=$1", [
          p.id,
        ]),
        "succeeded",
      );
    },
  );
  await t.test(
    "method changes affect future unreserved earnings and keep active snapshots; beneficiary change blocked",
    async () => {
      const o = await order();
      await verify(o);
      const p = await reserve(await earning(o));
      await assert.rejects(
        db.query("select begin_creator_beneficiary($1,'8765')", [creator]),
      );
      await scalar("select claim_creator_payout($1) value", [p.id]);
      await transfer(p, "PENDING");
      await method("easy_split");
      assert.equal(
        await scalar(
          "select payout_method value from creator_payouts where id=$1",
          [p.id],
        ),
        "pg_payouts",
      );
      assert.equal(
        await scalar(
          "select beneficiary_reference value from creator_payouts where id=$1",
          [p.id],
        ),
        p.beneficiary_reference,
      );
      const next = await order();
      await verify(next);
      assert.equal(await reserve(await earning(next)), null);
      await transfer(p, "SUCCESS", "COMPLETED");
      await method();
      const b = await beneficiary();
      assert.notEqual(b.provider_id, p.beneficiary_reference);
      assert.equal(
        await scalar(
          "select beneficiary_reference value from creator_payouts where id=$1",
          [p.id],
        ),
        p.beneficiary_reference,
      );
    },
  );
  await t.test(
    "suspension preserves valid outstanding sales, blocks payouts; Production cannot reserve",
    async () => {
      const o = await order();
      await identity("authenticated", admin);
      await db.query("select review_creator($1,'suspended','Review')", [
        creator,
      ]);
      await identity("service_role");
      await verify(o);
      assert.notEqual((await earning(o)).creator_minor, null);
      assert.equal(await reserve(await earning(o)), null);
      await identity("authenticated", admin);
      await db.query("select review_creator($1,'approved','Reviewed')", [
        creator,
      ]);
      await identity("postgres");
      await db.exec(
        "update notes set published=true where slug='creator-note'",
      );
      const prod = await order("creator-note", "production");
      await verify(prod);
      assert.equal(await reserve(await earning(prod)), null);
      assert.equal(
        await scalar(
          "select hold_reason value from creator_earnings where order_id=$1",
          [prod.id],
        ),
        "production_disabled",
      );
    },
  );
  await t.test(
    "RLS: other creators and anonymous cannot read; creators cannot mutate ledgers or provider fields",
    async () => {
      const tables = [
        "creator_payout_profiles",
        "creator_payout_terms",
        "creator_beneficiaries",
        "creator_earnings",
        "creator_payouts",
        "creator_financial_events",
        "creator_financial_adjustments",
      ];
      await identity("anon");
      for (const table of tables)
        await assert.rejects(db.query("select * from " + table));
      await identity("authenticated", other);
      for (const table of tables)
        assert.equal(
          Number(await scalar("select count(*) value from " + table)),
          0,
        );
      await identity("authenticated", creator);
      assert.ok(
        Number(await scalar("select count(*) value from creator_earnings")) > 0,
      );
      for (const table of tables)
        await assert.rejects(db.query("delete from " + table));
      await assert.rejects(
        db.query("update creator_earnings set creator_minor=1000000"),
      );
      await assert.rejects(
        db.query("update creator_payouts set status='succeeded'"),
      );
      await assert.rejects(
        db.query("update creator_beneficiaries set provider_status='VERIFIED'"),
      );
      await assert.rejects(
        db.query("select reserve_creator_payout($1)", [pending.id]),
      );
      await assert.rejects(db.query("select set_creator_payout_policy(0,0)"));
      await assert.rejects(
        db.query("select begin_creator_beneficiary($1,'5555')", [other]),
      );
      await identity("service_role");
      for (const table of tables)
        await assert.rejects(db.query("delete from " + table));
      await identity("postgres");
      const normal = "00000000-0000-4000-8000-000000000099";
      await db.query("insert into auth.users(id) values($1)", [normal]);
      for (const table of tables)
        assert.equal(
          await scalar(
            "select relrowsecurity value from pg_class where oid=$1::regclass",
            ["public." + table],
          ),
          true,
        );
      await identity("authenticated", normal);
      for (const table of tables)
        assert.equal(
          Number(await scalar("select count(*) value from " + table)),
          0,
        );
      await assert.rejects(
        db.query(
          "select save_payout_method('pg_payouts','2026-09-28-v1',true)",
        ),
      );
      await assert.rejects(db.query("select set_creator_payout_policy(0,0)"));
    },
  );
});

for (const scenario of [
  "before-payment",
  "before-payout",
  "reserved",
  "unknown",
  "paid",
  "reversed",
  "failed",
]) {
  test(`refund ledger: ${scenario}, duplicates and retained history`, async (t) => {
    const f = await payoutDatabase(t);
    const {
      scalar,
      order,
      verify,
      earning,
      policy,
      method,
      beneficiary,
      reserve,
      adjust,
      transfer,
    } = f;
    await policy();
    await method();
    await beneficiary();
    const o = await order();
    if (scenario === "before-payment") await adjust(o, 2500, "partial-1");
    await verify(o);
    const e = await earning(o);
    let p;
    if (!["before-payment", "before-payout"].includes(scenario))
      p = await reserve(e);
    if (scenario === "unknown")
      await transfer(p, "UNKNOWN", "RECONCILE_REQUIRED");
    if (["paid", "reversed"].includes(scenario))
      await transfer(p, "SUCCESS", "COMPLETED");
    if (scenario === "failed")
      await transfer(p, "FAILED", "BENE_BANK_DECLINED");
    if (scenario === "reversed") {
      await transfer(p, "REVERSED");
      await transfer(p, "PENDING");
      await transfer(p, "SUCCESS", "COMPLETED");
    }
    await Promise.all([
      adjust(o, 2500, "partial-1"),
      adjust(o, 2500, "partial-1"),
    ]);
    assert.equal(
      Number(
        await scalar(
          "select count(*) value from creator_financial_adjustments",
        ),
      ),
      1,
    );
    assert.equal(Number((await earning(o)).gross_minor), 10000);
    assert.equal(Number((await earning(o)).creator_minor), 8267);
    await f.identity("authenticated", creator);
    const summary = await scalar(
      "select creator_financial_summary('sandbox') value",
    );
    assert.equal(Number(summary.net_creator_minor), 6201);
    await f.identity("service_role");
    if (p) {
      assert.equal(
        Number(
          await scalar(
            "select amount_minor value from creator_payouts where id=$1",
            [p.id],
          ),
        ),
        8267,
      );
      assert.equal(
        await scalar(
          "select reconciliation_required value from creator_payouts where id=$1",
          [p.id],
        ),
        true,
      );
      assert.equal(
        await scalar("select claim_creator_payout($1) value", [p.id]),
        null,
      );
      if (scenario === "paid")
        assert.equal(
          await scalar("select status value from creator_payouts where id=$1", [
            p.id,
          ]),
          "succeeded",
        );
      if (scenario === "reversed")
        assert.equal(
          await scalar("select status value from creator_payouts where id=$1", [
            p.id,
          ]),
          "reversed",
        );
      const later = await order();
      await verify(later);
      assert.equal(await reserve(await earning(later)), null);
    } else {
      const adjusted = await reserve(e);
      assert.equal(Number(adjusted.amount_minor), 6201);
    }
    await adjust(o, 7500, "remaining");
    await verify(o); // late original webhook cannot restore the refundable balance
    await f.identity("authenticated", creator);
    assert.equal(
      Number(
        (await scalar("select creator_financial_summary('sandbox') value"))
          .net_creator_minor,
      ),
      p ? 8267 : 0,
    ); // later sale remains owed in p scenarios
    await f.identity("service_role");
    await assert.rejects(adjust(o, 1, "excess"));
    await assert.rejects(adjust(o, 2501, "partial-1"));
  });
}
