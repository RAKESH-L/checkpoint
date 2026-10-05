import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { payoutDatabase, admin, creator, other } from "./helpers/payout-db.mjs";

async function policy(h, mode, value, hold = 0) {
  await h.identity("authenticated", admin);
  await h.db.query("select set_creator_payout_policy_v2($1,$2,$3)", [
    mode,
    value,
    hold,
  ]);
  await h.identity("service_role");
}
async function sale(h, rupees) {
  await h.identity("postgres");
  await h.db.query(
    "update notes set original_price=$1,discounted_price=$1,price=$1 where slug='creator-note'",
    [rupees],
  );
  const o = await h.order();
  await h.verify(o);
  return [o, await h.earning(o)];
}
const net = async (h, e) => {
  await h.identity("postgres");
  const value = await h.scalar("select creator_net_minor($1) value", [e.id]);
  await h.identity("service_role");
  return value === null ? null : Number(value);
};

test("fixed caps, percentage rounding and immutable policy versions", async (t) => {
  const h = await payoutDatabase(t);
  const snapshots = [];
  for (const [mode, value, price, platform, creatorShare] of [
    ["fixed", 100, 19, 100, 1800],
    ["fixed", 200, 49, 200, 4700],
    ["fixed", 300, 19, 300, 1600],
    ["fixed", 300, 2, 200, 0],
    ["percentage", 1000, 100, 1000, 9000],
    ["percentage", 1000, 19, 190, 1710],
    ["percentage", 1250, 19.01, 237, 1664],
    ["fixed", 150, 19, 150, 1750],
  ]) {
    await policy(h, mode, value);
    const [o, e] = await sale(h, price);
    assert.equal(e.platform_minor, platform);
    assert.equal(e.creator_minor, creatorShare);
    assert.equal(e.commission_mode, mode);
    assert.equal(e.commission_fixed_minor, mode === "fixed" ? value : null);
    assert.equal(e.commission_bps, mode === "percentage" ? value : null);
    await h.verify(o); // Duplicate authoritative event cannot replace snapshot.
    snapshots.push([o, e]);
  }
  assert.equal(
    new Set(snapshots.map(([, e]) => e.policy_version)).size,
    snapshots.length,
  );
  for (const [o, e] of snapshots) assert.deepEqual(await h.earning(o), e);
  await h.identity("authenticated", admin);
  await assert.rejects(
    h.db.query("select reconcile_creator_calculation($1,'Cannot overwrite')", [
      snapshots[0][1].id,
    ]),
  );
});

for (const mode of ["fixed", "percentage"]) {
  test(`${mode} refunds use snapshot: partial, full, duplicate, out of order and paid adjustment`, async (t) => {
    const h = await payoutDatabase(t);
    await policy(h, mode, mode === "fixed" ? 100 : 1000);
    await h.method();
    await h.beneficiary();
    const [o, e] = await sale(h, 19);
    await policy(h, mode === "fixed" ? "percentage" : "fixed", 500);
    await h.adjust(o, 500, "partial");
    await h.adjust(o, 500, "partial");
    assert.equal(await net(h, e), mode === "fixed" ? 1300 : 1260);
    await h.adjust(o, 1350, "near-full");
    assert.equal(await net(h, e), mode === "fixed" ? 0 : 45);
    await h.adjust(o, 50, "full");
    assert.equal(await net(h, e), 0);
    const after = await h.earning(o);
    for (const key of [
      "gross_minor",
      "creator_minor",
      "platform_minor",
      "commission_mode",
      "commission_fixed_minor",
      "commission_bps",
      "policy_version",
      "calculated_at",
    ])
      assert.deepEqual(after[key], e[key]);

    await policy(h, mode, mode === "fixed" ? 100 : 1000);
    const early = await h.order();
    await h.adjust(early, 500, "early");
    await h.verify(early);
    const ee = await h.earning(early);
    assert.equal(await net(h, ee), mode === "fixed" ? 1300 : 1260);
    await h.adjust(early, 500, "early");
    assert.equal(await net(h, ee), mode === "fixed" ? 1300 : 1260);

    const [paid, pe] = await sale(h, 19);
    const payout = await h.reserve(pe);
    assert.ok(payout);
    await h.db.query("select claim_creator_payout($1)", [payout.id]);
    await h.transfer(payout, "SUCCESS", "COMPLETED");
    await h.adjust(paid, 500, "paid-partial");
    const stored = await h.scalar(
      "select to_jsonb(p) value from creator_payouts p where id=$1",
      [payout.id],
    );
    assert.equal(stored.status, "succeeded");
    assert.equal(stored.amount_minor, payout.amount_minor);
    assert.equal(stored.reconciliation_required, true);
    await h.adjust(paid, 1400, "paid-full");
    assert.equal(await net(h, pe), 0);
  });
}

test("010 preserves 009 historical data; pending calculations require explicit admin reconciliation", async (t) => {
  const h = await payoutDatabase(t, { throughMigration: 9 });
  const [pending, uncomputed] = await sale(h, 19);
  await h.policy(1250, 25);
  const [paid, calculated] = await sale(h, 19.01);
  await h.identity("postgres");
  const tables = [
    "notes",
    "creator_profiles",
    "orders",
    "payments",
    "purchases",
    "creator_financial_adjustments",
    "creator_financial_events",
  ];
  const snapshots = await Promise.all(
    tables.map((table) => h.db.query(`select * from ${table}`)),
  );
  const settings = await h.scalar(
    "select to_jsonb(s) value from site_settings s",
  );
  await h.db.exec(
    await readFile(
      "supabase/migrations/010_creator_commission_modes.sql",
      "utf8",
    ),
  );
  for (let i = 0; i < tables.length; i++)
    assert.deepEqual(
      (await h.db.query(`select * from ${tables[i]}`)).rows,
      snapshots[i].rows,
    );
  assert.deepEqual(await h.earning(paid), {
    ...calculated,
    commission_mode: "percentage",
    commission_fixed_minor: null,
  });
  assert.deepEqual(await h.earning(pending), {
    ...uncomputed,
    commission_mode: null,
    commission_fixed_minor: null,
  });
  assert.deepEqual(
    await h.scalar("select to_jsonb(s) value from site_settings s"),
    {
      ...settings,
      creator_commission_mode: "percentage",
      creator_commission_fixed_minor: null,
    },
  );
  await policy(h, "fixed", 200);
  assert.equal((await h.earning(pending)).creator_minor, null);
  await h.identity("authenticated", admin);
  await assert.rejects(
    h.db.query("select reconcile_creator_calculation($1,'')", [uncomputed.id]),
  );
  await h.db.query(
    "select reconcile_creator_calculation($1,'Historical review approved')",
    [uncomputed.id],
  );
  const resolved = await h.earning(pending);
  assert.equal(resolved.creator_minor, 1700);
  assert.equal(resolved.commission_mode, "fixed");
  assert.equal(
    await h.scalar(
      "select count(*)::integer value from creator_financial_events where kind='calculation_reconciled'",
    ),
    1,
  );
});

test("no defaults, strict policy shapes, admin-only RPC, preserved financial RLS", async (t) => {
  const h = await payoutDatabase(t);
  await h.identity("postgres");
  const initial = await h.scalar(
    "select to_jsonb(s) value from site_settings s",
  );
  for (const key of [
    "creator_commission_mode",
    "creator_commission_fixed_minor",
    "creator_commission_bps",
    "creator_policy_version",
    "creator_hold_seconds",
  ])
    assert.equal(initial[key], null);
  await h.db.query("update profiles set role='user' where id=$1", [other]);
  for (const [role, id] of [
    ["anon", ""],
    ["authenticated", creator],
    ["authenticated", other],
    ["service_role", ""],
  ]) {
    await h.identity(role, id);
    await assert.rejects(
      h.db.query("select set_creator_payout_policy_v2('fixed',100,0)"),
    );
    await assert.rejects(h.db.query("select set_creator_payout_policy(100,0)"));
    await assert.rejects(
      h.db.query(
        "update site_settings set creator_commission_mode='fixed',creator_commission_fixed_minor=100",
      ),
    );
    await assert.rejects(
      h.db.query("update creator_earnings set commission_fixed_minor=100"),
    );
  }
  await h.identity("authenticated", admin);
  for (const args of [
    ["fixed", null, 0],
    [null, 100, 0],
    ["bogus", 100, 0],
    ["percentage", 10001, 0],
    ["fixed", -1, 0],
    ["fixed", 100, -1],
    ["fixed", 100, 31536001],
    ["fixed", "9007199254740992", 0],
  ])
    await assert.rejects(
      h.db.query("select set_creator_payout_policy_v2($1,$2,$3)", args),
    );
  await policy(h, "fixed", 100, null);
  await h.identity("postgres");
  for (const sql of [
    "creator_commission_bps=100",
    "creator_commission_fixed_minor=null",
    "creator_commission_mode=null",
    "creator_commission_mode='bogus'",
    "creator_commission_mode='percentage',creator_commission_fixed_minor=null",
  ])
    await assert.rejects(h.db.query("update site_settings set " + sql));
  const [, e] = await sale(h, 19);
  await h.identity("postgres");
  for (const sql of [
    "commission_bps=100",
    "commission_fixed_minor=null",
    "commission_mode=null",
    "commission_mode='percentage',commission_fixed_minor=null",
  ])
    await assert.rejects(
      h.db.query("update creator_earnings set " + sql + " where id=$1", [e.id]),
    );
  assert.equal(
    await h.scalar(
      "select count(*)::integer value from pg_class where relname in ('creator_payout_profiles','creator_payout_terms','creator_beneficiaries','creator_earnings','creator_payouts','creator_financial_adjustments','creator_financial_events') and relrowsecurity",
    ),
    7,
  );
  await h.policy(1000); // Old caller remains a safe, versioned percentage operation.
  assert.equal((await h.earning({ id: e.order_id })).commission_mode, "fixed");
  await policy(h, null, null);
  const [, pending] = await sale(h, 19);
  assert.equal(pending.creator_minor, null);
});
