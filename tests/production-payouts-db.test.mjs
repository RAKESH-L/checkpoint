import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { payoutDatabase, creator } from "./helpers/payout-db.mjs";
test("011 preserves Phase 2 history, defaults unbound and limits environment configuration to owner", async (t) => {
  const f = await payoutDatabase(t, { throughMigration: 10 });
  await f.policy();
  await f.method();
  await f.beneficiary();
  const o = await f.order();
  await f.verify(o);
  const e = await f.earning(o);
  const p = await f.reserve(e);
  await f.db.query("select claim_creator_payout($1)", [p.id]);
  await f.transfer(p, "SUCCESS", "COMPLETED");
  await f.identity("postgres");
  const tables = [
    "notes",
    "orders",
    "payments",
    "purchases",
    "creator_earnings",
    "creator_beneficiaries",
    "creator_payouts",
    "creator_financial_adjustments",
    "creator_financial_events",
    "site_settings",
  ];
  const before = await Promise.all(
    tables.map((table) => f.db.query("select * from " + table)),
  );
  await f.db.exec(
    await readFile(
      "supabase/migrations/011_production_creator_payouts.sql",
      "utf8",
    ),
  );
  for (let i = 0; i < tables.length; i++)
    assert.deepEqual(
      (await f.db.query("select * from " + tables[i])).rows,
      before[i].rows,
    );
  assert.equal(
    await f.scalar("select creator_payout_environment() value"),
    null,
  );
  assert.equal(
    await f.scalar(
      "select relrowsecurity value from pg_class where relname='creator_payout_runtime'",
    ),
    true,
  );
  for (const role of ["anon", "authenticated", "service_role"]) {
    await f.identity(role, role === "authenticated" ? creator : "");
    await assert.rejects(
      f.db.query("update creator_payout_runtime set environment='production'"),
    );
    await assert.rejects(f.db.query("select * from creator_payout_runtime"));
  }
  await f.identity("service_role");
  await assert.rejects(
    f.db.query("select begin_creator_beneficiary_v2($1,'2222','production')", [
      creator,
    ]),
  );
  await assert.rejects(
    f.db.query("select reserve_creator_payout_v2($1,'sandbox')", [e.id]),
  );
  await f.identity("postgres");
  await f.db.exec("update creator_payout_runtime set environment='production'");
  await f.identity("service_role");
  await assert.rejects(
    f.db.query("select claim_creator_payout_v2($1,'sandbox')", [p.id]),
  );
  await f.transfer(p, "PENDING", "PENDING"); // Existing signed evidence does not need execution binding.
  assert.equal(
    await f.scalar("select status value from creator_payouts where id=$1", [
      p.id,
    ]),
    "succeeded",
  );
  const sandbox = await f.order();
  await f.verify(sandbox);
  await assert.rejects(
    f.db.query("select reserve_creator_payout_v2($1,'production')", [
      (await f.earning(sandbox)).id,
    ]),
  );
  const prod = await f.order("creator-note", "production");
  await f.verify(prod);
  const pe = await f.earning(prod);
  await assert.rejects(
    f.db.query("select reserve_creator_payout_v2($1,'sandbox')", [pe.id]),
  );
  assert.equal(await f.reserve(pe), null); // Sandbox beneficiary cannot pay Production earning.
  for (const name of [
    "begin_creator_beneficiary_v2(uuid,text,text)",
    "reserve_creator_payout_v2(uuid,text)",
    "claim_creator_payout_v2(uuid,text)",
  ]) {
    await f.identity("postgres");
    for (const role of ["anon", "authenticated"])
      assert.equal(
        await f.scalar("select has_function_privilege($1,$2,'EXECUTE') value", [
          role,
          name,
        ]),
        false,
      );
  }
});
