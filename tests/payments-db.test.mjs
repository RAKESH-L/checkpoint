import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { createHmac } from "node:crypto";
import { build } from "esbuild";
const owner = "00000000-0000-4000-8000-000000000001";
const customer = "00000000-0000-4000-8000-000000000002";
const other = "00000000-0000-4000-8000-000000000003";
test("Cashfree migration: atomic fulfillment, RLS and environment isolation", async (t) => {
  const db = new PGlite({ extensions: { pg_trgm } });
  t.after(() => db.close());
  await db.exec(`
 create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create schema storage; create schema extensions;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 grant usage on schema auth,storage to anon,authenticated;
 grant execute on function auth.uid() to anon,authenticated;
 create table public.notes(id bigint generated always as identity primary key,title text not null,description text,price numeric,page_count integer,published boolean default false,created_at timestamptz default now());
 insert into public.notes(title,price,page_count,published) values('Test Note',25,10,true);
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
 alter table storage.objects enable row level security;
 grant select,insert,update,delete on storage.objects to anon,authenticated;
 create function storage.foldername(text) returns text[] language sql immutable as $$ select (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1] $$;
 insert into auth.users values('${owner}'),('${customer}'),('${other}');
 `);
  for (const file of (await readdir("supabase/migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.exec(await readFile("supabase/migrations/" + file, "utf8"));
  await db.exec(
    `update notes set slug='test-note';update profiles set role='admin' where id='${owner}';update notes set pdf_path='${owner}/test.pdf' where slug='test-note';insert into storage.objects(bucket_id,name) values('notes-pdfs','${owner}/test.pdf');`,
  );
  const identity = async (role, id = "") => {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    await db.exec("set role " + role);
  };
  const reserve = async (
    user = customer,
    slug = "test-note",
    env = "sandbox",
  ) =>
    (
      await db.query("select reserve_payment_order($1,$2,$3,$4,null) value", [
        user,
        slug,
        env,
        "test@example.test",
      ])
    ).rows[0].value;
  await t.test(
    "public signup metadata cannot promote customer profiles or overwrite existing admin",
    async () => {
      await identity("postgres");
      await db.exec(
        "alter table auth.users add column raw_user_meta_data jsonb",
      );
      const newcomer = "00000000-0000-4000-8000-000000000004";
      await db.query(
        "insert into auth.users(id,raw_user_meta_data) values($1,$2)",
        [newcomer, JSON.stringify({ role: "admin", full_name: "Customer" })],
      );
      assert.equal(
        (await db.query("select role from profiles where id=$1", [newcomer]))
          .rows[0].role,
        "user",
      );
      await db.query(
        "update auth.users set raw_user_meta_data=$2 where id=$1",
        [newcomer, JSON.stringify({ role: "admin" })],
      );
      assert.equal(
        (await db.query("select role from profiles where id=$1", [newcomer]))
          .rows[0].role,
        "user",
      );
      assert.equal(
        (await db.query("select role from profiles where id=$1", [owner]))
          .rows[0].role,
        "admin",
      );
      await identity("authenticated", newcomer);
      assert.equal(
        (await db.query("select public.is_admin() value")).rows[0].value,
        false,
      );
      await assert.rejects(
        db.query("update profiles set role='admin' where id=$1", [newcomer]),
        (e) => e.code === "42501",
      );
      await assert.rejects(
        db.query("select public.payment_admin_report('sandbox')"),
        (e) => e.code === "42501",
      );
      await assert.rejects(
        db.query("select * from public.payment_customers('sandbox',0)"),
        (e) => e.code === "42501",
      );
      await identity("postgres");
    },
  );
  let order;
  await t.test(
    "private PDF metadata requires the narrow server grant; browser roles stay denied",
    async () => {
      await identity("postgres");
      await db.exec(
        "revoke select(slug,pdf_path) on public.notes from service_role",
      );
      await identity("service_role");
      await assert.rejects(
        db.query("select pdf_path from public.notes where slug='test-note'"),
        (e) => e.code === "42501",
      );
      await identity("postgres");
      await db.exec(
        await readFile(
          "supabase/migrations/007_private_pdf_service_read.sql",
          "utf8",
        ),
      );
      await identity("service_role");
      assert.equal(
        (
          await db.query(
            "select pdf_path from public.notes where slug='test-note'",
          )
        ).rows[0].pdf_path,
        `${owner}/test.pdf`,
      );
      await assert.rejects(
        db.query("select * from public.notes"),
        (e) => e.code === "42501",
      );
      for (const role of ["anon", "authenticated"]) {
        await identity(role, customer);
        await assert.rejects(
          db.query("select pdf_path from public.notes"),
          (e) => e.code === "42501",
        );
      }
      await identity("postgres");
      assert.equal(
        (
          await db.query(
            "select public from storage.buckets where id='notes-pdfs'",
          )
        ).rows[0].public,
        false,
      );
      assert.equal(
        (
          await db.query(
            "select count(*) from storage.objects where bucket_id='notes-pdfs'",
          )
        ).rows[0].count,
        1,
      );
    },
  );
  const record = async (overrides = {}) => {
    const p = {
      id: order.id,
      env: order.environment,
      merchant: order.merchant_order_id,
      provider: "cf-test-1",
      customer: order.user_id,
      amount: order.amount,
      currency: "INR",
      status: "PAID",
      payment: "pay-1",
      paymentStatus: "SUCCESS",
      event: "event-1",
      ...overrides,
    };
    return db.query(
      "select record_verified_payment($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) status",
      Object.values(p),
    );
  };
  // Roll back each hardening scenario to keep the original regression fixture intact.
  const isolated = async (fn) => {
    await identity("postgres");
    await db.exec("begin");
    try {
      await fn();
    } finally {
      await db.exec("reset role");
      await db.exec("rollback");
    }
  };
  const rejectsCode = async (fn, code) => {
    // An expected SQL error must not abort the surrounding scenario transaction.
    await db.exec("savepoint expected_error");
    try {
      await assert.rejects(fn, (error) => error.code === code);
    } finally {
      await db.exec("rollback to savepoint expected_error");
    }
  };
  await t.test(
    "browser roles cannot reserve, fulfill, or write payment data",
    async () => {
      for (const role of ["anon", "authenticated"]) {
        await identity(role, customer);
        await assert.rejects(() => reserve());
        await assert.rejects(() =>
          db.query(
            "insert into purchases(user_id,note_slug,environment,order_id) values($1,'test-note','sandbox',gen_random_uuid())",
            [customer],
          ),
        );
        await assert.rejects(() =>
          db.query(
            "select record_verified_payment(gen_random_uuid(),'sandbox','fake','fake',$1,25,'INR','PAID','p','SUCCESS','e')",
            [customer],
          ),
        );
      }
    },
  );
  await t.test(
    "database price authority and double-click reservation",
    async () => {
      await identity("service_role");
      order = await reserve();
      assert.equal(Number(order.amount), 25);
      const deadline = (
        await db.query(
          "select extract(epoch from expires_at-created_at) seconds from orders where id=$1",
          [order.id],
        )
      ).rows[0];
      assert.equal(Number(deadline.seconds), 1800);
      assert.equal((await reserve()).id, order.id);
      assert.equal(
        (await db.query("select count(*) from orders")).rows[0].count,
        1,
      );
      assert.equal(
        (await db.query("select claim_payment_check($1) ok", [order.id]))
          .rows[0].ok,
        true,
      );
      assert.equal(
        (await db.query("select claim_payment_check($1) ok", [order.id]))
          .rows[0].ok,
        false,
      );
    },
  );
  await t.test("invalid/draft/missing PDF products rejected", async () => {
    await assert.rejects(() => reserve(other, "missing"));
    await identity("postgres");
    await db.exec("update notes set published=false");
    await identity("service_role");
    await assert.rejects(() => reserve(other));
    await identity("postgres");
    await db.exec("update notes set published=true,pdf_path=null");
    await identity("service_role");
    await assert.rejects(() => reserve(other));
    await identity("postgres");
    await db.exec(`update notes set pdf_path='${owner}/test.pdf'`);
    await identity("service_role");
  });
  await t.test(
    "wrong amount/currency/order/customer/environment cannot grant access",
    async () => {
      for (const patch of [
        { amount: 1 },
        { currency: "USD" },
        { merchant: "fake" },
        { customer: other },
        { env: "production" },
        { status: "ACTIVE" },
      ])
        await assert.rejects(() => record(patch));
      assert.equal(
        (await db.query("select count(*) from purchases")).rows[0].count,
        0,
      );
    },
  );
  await t.test(
    "pending, failed and dropped attempts never unlock",
    async () => {
      for (const state of ["PENDING", "FAILED", "USER_DROPPED"])
        await record({ status: "ACTIVE", paymentStatus: state, event: state });
      assert.equal(
        (await db.query("select count(*) from purchases")).rows[0].count,
        0,
      );
    },
  );
  await t.test(
    "success creates one entitlement, replay/stale failure cannot downgrade",
    async () => {
      for (let i = 0; i < 10; i++) await record();
      await record({
        status: "ACTIVE",
        paymentStatus: "FAILED",
        event: "late-failure",
      });
      assert.equal(
        (await db.query("select count(*) from purchases")).rows[0].count,
        1,
      );
      assert.equal(
        (await db.query("select count(*) from payments")).rows[0].count,
        1,
      );
      assert.equal(
        (await db.query("select status from orders")).rows[0].status,
        "paid",
      );
      assert.equal(
        (await db.query("select status from payments")).rows[0].status,
        "SUCCESS",
      );
      await assert.rejects(() => reserve());
    },
  );
  await t.test(
    "customer owns only their rows and safe library metadata",
    async () => {
      await identity("authenticated", customer);
      assert.equal((await db.query("select * from purchases")).rows.length, 1);
      assert.equal(
        (await db.query("select * from my_payment_library('sandbox')")).rows
          .length,
        1,
      );
      assert.equal(
        (await db.query("select * from my_payment_library('production')")).rows
          .length,
        0,
      );
      await assert.rejects(() => db.exec("update orders set status='paid'"));
      await assert.rejects(() => db.exec("select pdf_path from notes"));
      await assert.rejects(() =>
        db.exec("select payment_admin_report('sandbox')"),
      );
      await assert.rejects(() =>
        db.exec("select payment_customers('sandbox')"),
      );
      await identity("authenticated", other);
      for (const table of ["orders", "purchases", "payments", "payment_events"])
        assert.equal((await db.query("select * from " + table)).rows.length, 0);
      assert.equal(
        (await db.query("select * from my_payment_library('sandbox')")).rows
          .length,
        0,
      );
      await identity("anon");
      await assert.rejects(() => db.exec("select * from purchases"));
    },
  );
  await t.test("paid revenue counted once and sandbox isolated", async () => {
    await identity("authenticated", owner);
    const report = (
      await db.query("select payment_admin_report('sandbox') report")
    ).rows[0].report;
    assert.equal(report.revenue, 25);
    assert.equal(report.paid, 1);
    assert.equal(report.products, 1);
    assert.equal(
      (await db.query("select payment_admin_report('production') report"))
        .rows[0].report.revenue,
      0,
    );
    assert.equal(
      (await db.query("select * from payment_customers('sandbox')")).rows[0]
        .purchases,
      1,
    );
  });
  await t.test(
    "private PDF and category regression remain protected",
    async () => {
      await identity("authenticated", customer);
      assert.equal(
        (
          await db.query(
            "select id,name,slug,description,created_at from categories order by name",
          )
        ).rows.length,
        17,
      );
      assert.equal(
        (
          await db.query(
            "select * from storage.objects where bucket_id='notes-pdfs'",
          )
        ).rows.length,
        0,
      );
      await identity("postgres");
      assert.equal(
        (
          await db.query(
            "select public from storage.buckets where id='notes-pdfs'",
          )
        ).rows[0].public,
        false,
      );
      assert.equal(
        (await db.query("select count(*) from storage.objects")).rows[0].count,
        1,
      );
      await db.exec("update notes set published=false");
      await identity("authenticated", customer);
      assert.equal((await db.query("select id from notes")).rows.length, 0);
      assert.equal(
        (await db.query("select * from my_payment_library('sandbox')")).rows
          .length,
        1,
      );
    },
  );

  await t.test("INR 1 minimum enforced on both tables and reservation", () =>
    isolated(async () => {
      await db.exec("update notes set published=true");
      for (const amount of [0.01, 0.99]) {
        await rejectsCode(
          () =>
            db.query("update orders set amount=$1 where id=$2", [
              amount,
              order.id,
            ]),
          "23514",
        );
        await rejectsCode(
          () =>
            db.query("update payments set amount=$1 where order_id=$2", [
              amount,
              order.id,
            ]),
          "23514",
        );
        await db.query("update notes set discounted_price=$1", [amount]);
        await identity("service_role");
        await rejectsCode(() => reserve(other), "P0002");
        await identity("postgres");
      }
      await db.exec("update notes set discounted_price=1");
      await identity("service_role");
      const minimum = await reserve(other);
      assert.equal(Number(minimum.amount), 1);
      await db.query(
        "insert into payments(order_id,environment,cashfree_payment_id,status,amount,currency) values($1,'sandbox','minimum','PENDING',1,'INR')",
        [minimum.id],
      );
      assert.equal(
        (
          await db.query("select amount from payments where order_id=$1", [
            minimum.id,
          ])
        ).rows[0].amount,
        "1.00",
      );
    }),
  );

  await t.test(
    "payment and event foreign keys block both environment mismatch directions",
    () =>
      isolated(async () => {
        await db.exec("update notes set published=true");
        await identity("service_role");
        const production = await reserve(other, "test-note", "production");
        for (const [target, wrong] of [
          [order, "production"],
          [production, "sandbox"],
        ]) {
          await rejectsCode(
            () =>
              db.query(
                "insert into payments(order_id,environment,cashfree_payment_id,status,amount,currency) values($1,$2,'mismatch','PENDING',25,'INR')",
                [target.id, wrong],
              ),
            "23503",
          );
          await rejectsCode(
            () =>
              db.query(
                "insert into payment_events(order_id,environment,event_key,status) values($1,$2,'mismatch','pending')",
                [target.id, wrong],
              ),
            "23503",
          );
        }
        for (const target of [order, production]) {
          await db.query(
            "insert into payment_events(order_id,environment,event_key,status) values($1,$2,'shared-event','pending')",
            [target.id, target.environment],
          );
          await rejectsCode(
            () =>
              db.query(
                "insert into payment_events(order_id,environment,event_key,status) values($1,$2,'shared-event','paid')",
                [target.id, target.environment],
              ),
            "23505",
          );
        }
        assert.equal(
          (
            await db.query(
              "select count(*) from payment_events where event_key='shared-event'",
            )
          ).rows[0].count,
          2,
        );
      }),
  );

  await t.test(
    "event keys and internal states are constrained, with atomic rollback",
    () =>
      isolated(async () => {
        await identity("service_role");
        for (const key of [null, "", "   ", "\t\n"]) {
          await rejectsCode(
            () =>
              db.query(
                "insert into payment_events(order_id,environment,event_key,status) values($1,'sandbox',$2,'pending')",
                [order.id, key],
              ),
            key === null ? "23502" : "23514",
          );
          await rejectsCode(
            () => record({ event: key, payment: "must-not-exist" }),
            "23514",
          );
        }
        for (const state of ["SUCCESS", "unknown", "", null]) {
          await rejectsCode(
            () =>
              db.query(
                "insert into payment_events(order_id,environment,event_key,status) values($1,'sandbox','invalid-state',$2)",
                [order.id, state],
              ),
            state === null ? "23502" : "23514",
          );
        }
        for (const state of [
          "created",
          "pending",
          "paid",
          "failed",
          "cancelled",
          "refunded",
        ]) {
          await db.query(
            "insert into payment_events(order_id,environment,event_key,status) values($1,'sandbox',$2,$3)",
            [order.id, "state-" + state, state],
          );
        }
        assert.equal(
          (
            await db.query(
              "select count(*) from payments where cashfree_payment_id='must-not-exist'",
            )
          ).rows[0].count,
          0,
        );
        assert.equal(
          (await db.query("select status from orders where id=$1", [order.id]))
            .rows[0].status,
          "paid",
        );
      }),
  );

  await t.test("ten orders per hour are isolated by user and environment", () =>
    isolated(async () => {
      await db.exec("update notes set published=true");
      await identity("service_role");
      // Fill sandbox quota with expired unpaid orders so no order can be reused.
      await db.query(
        `insert into orders(environment,user_id,note_slug,note_title,merchant_order_id,amount,customer_email,expires_at)
      select 'sandbox',$1,'test-note','Test Note','quota-'||i,25,'test@example.test',now()-interval '1 minute' from generate_series(1,10) i`,
        [other],
      );
      await rejectsCode(() => reserve(other, "test-note", "sandbox"), "P0003");
      const production = await reserve(other, "test-note", "production");
      assert.equal(production.environment, "production");
      // Fill production quota too: the earlier sandbox rows do not affect the count.
      await db.query(
        "update orders set expires_at=now()-interval '1 minute' where id=$1",
        [production.id],
      );
      await db.query(
        `insert into orders(environment,user_id,note_slug,note_title,merchant_order_id,amount,customer_email,expires_at)
      select 'production',$1,'test-note','Test Note','quota-prod-'||i,25,'test@example.test',now()-interval '1 minute' from generate_series(1,9) i`,
        [other],
      );
      await rejectsCode(
        () => reserve(other, "test-note", "production"),
        "P0003",
      );
      assert.equal(
        (await reserve(owner, "test-note", "sandbox")).environment,
        "sandbox",
      );
    }),
  );

  await t.test(
    "refunded orders cannot be downgraded by stale verified events",
    () =>
      isolated(async () => {
        await db.query("update orders set status='refunded' where id=$1", [
          order.id,
        ]);
        await identity("service_role");
        for (const patch of [
          { status: "ACTIVE", paymentStatus: "FAILED" },
          { status: "PAID", paymentStatus: "SUCCESS" },
        ]) {
          assert.equal(
            (await record({ ...patch, event: "after-refund" })).rows[0].status,
            "refunded",
          );
        }
        assert.equal(
          (
            await db.query("select count(*) from purchases where order_id=$1", [
              order.id,
            ])
          ).rows[0].count,
          1,
        );
      }),
  );

  await t.test(
    "status poll then immediate signed webhook fulfills exactly once despite cooldown",
    () =>
      isolated(async () => {
        await db.exec("update notes set published=true");
        await identity("service_role");
        const pending = await reserve(other);
        const originalFetch = globalThis.fetch;
        let paid = false,
          fetches = 0,
          claims = 0;
        const secret = "isolated-webhook-test-secret";
        const rpcKeys = [
          "p_order",
          "p_environment",
          "p_merchant",
          "p_provider_order",
          "p_customer",
          "p_amount",
          "p_currency",
          "p_provider_status",
          "p_payment",
          "p_payment_status",
          "p_event",
        ];
        globalThis.hardeningDb = {
          from(table) {
            assert.equal(table, "orders");
            const filters = {};
            return {
              select() {
                return this;
              },
              eq(key, value) {
                filters[key] = value;
                return this;
              },
              async maybeSingle() {
                const result = await db.query(
                  "select * from orders where merchant_order_id=$1 and environment=$2",
                  [filters.merchant_order_id, filters.environment],
                );
                return { data: result.rows[0] ?? null, error: null };
              },
            };
          },
          async rpc(name, args) {
            if (name === "claim_payment_check") {
              claims++;
              return {
                data: (
                  await db.query("select claim_payment_check($1) value", [
                    args.p_order,
                  ])
                ).rows[0].value,
                error: null,
              };
            }
            assert.equal(name, "record_verified_payment");
            const result = await db.query(
              "select record_verified_payment($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) value",
              rpcKeys.map((key) => args[key]),
            );
            return { data: result.rows[0].value, error: null };
          },
        };
        const stubs = {
          "server-only": "",
          "@/lib/auth": `export const getViewer=async()=>({user:{id:"${other}"},isAdmin:false});`,
          "@/utils/supabase/service":
            "export const createServiceClient=()=>globalThis.hardeningDb;",
          "./config": `export const CASHFREE_API_VERSION="2026-01-01";export const cashfreeConfig=()=>({mode:"sandbox",baseUrl:"https://sandbox.cashfree.com/pg",secret:"${secret}",appId:"fixture"});`,
          "@/lib/payments/config": `export const cashfreeConfig=()=>({mode:"sandbox",secret:"${secret}"});`,
        };
        const loadRoute = async (file) => {
          const bundle = await build({
            entryPoints: [file],
            bundle: true,
            write: false,
            platform: "node",
            format: "esm",
            plugins: [
              {
                name: "isolated-boundaries",
                setup(b) {
                  b.onResolve({ filter: /.*/ }, (a) =>
                    Object.hasOwn(stubs, a.path)
                      ? { path: a.path, namespace: "stub" }
                      : null,
                  );
                  b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({
                    contents: stubs[a.path],
                    loader: "js",
                  }));
                },
              },
            ],
          });
          return import(
            "data:text/javascript;base64," +
              Buffer.from(bundle.outputFiles[0].text).toString("base64")
          );
        };
        globalThis.fetch = async (url, options) => {
          fetches++;
          assert.equal(options.method, "GET");
          assert.ok(
            url.startsWith(
              "https://sandbox.cashfree.com/pg/orders/" +
                pending.merchant_order_id,
            ),
          );
          return Response.json(
            url.endsWith("/payments")
              ? [
                  {
                    order_id: pending.merchant_order_id,
                    cf_payment_id: "immediate-payment",
                    payment_amount: 25,
                    payment_currency: "INR",
                    payment_status: paid ? "SUCCESS" : "PENDING",
                    payment_time: new Date().toISOString(),
                  },
                ]
              : {
                  order_id: pending.merchant_order_id,
                  cf_order_id: "immediate-order",
                  order_amount: 25,
                  order_currency: "INR",
                  order_status: paid ? "PAID" : "ACTIVE",
                  customer_details: { customer_id: other },
                },
          );
        };
        try {
          const status = await loadRoute(
            "src/app/api/payments/cashfree/status/route.ts",
          );
          const webhook = await loadRoute(
            "src/app/api/payments/cashfree/webhook/route.ts",
          );
          const response = await status.GET(
            new Request(
              "https://test.example/api/payments/cashfree/status?order_id=" +
                pending.merchant_order_id,
            ),
          );
          assert.equal(response.status, 200);
          assert.equal((await response.json()).status, "pending");
          assert.equal(
            (
              await db.query("select claim_payment_check($1) value", [
                pending.id,
              ])
            ).rows[0].value,
            false,
          );
          paid = true;
          const raw = JSON.stringify({
            type: "PAYMENT_SUCCESS_WEBHOOK",
            data: { order: { order_id: pending.merchant_order_id } },
          });
          const timestamp = String(Date.now());
          const signature = createHmac("sha256", secret)
            .update(timestamp + raw)
            .digest("base64");
          for (let i = 0; i < 3; i++) {
            const received = await webhook.POST(
              new Request(
                "https://test.example/api/payments/cashfree/webhook",
                {
                  method: "POST",
                  headers: {
                    "x-webhook-timestamp": timestamp,
                    "x-webhook-signature": signature,
                  },
                  body: raw,
                },
              ),
            );
            assert.equal(received.status, 200);
          }
          assert.equal(claims, 1);
          assert.equal(fetches, 8);
          assert.equal(
            (
              await db.query("select status from orders where id=$1", [
                pending.id,
              ])
            ).rows[0].status,
            "paid",
          );
          assert.equal(
            (
              await db.query(
                "select count(*) from purchases where order_id=$1",
                [pending.id],
              )
            ).rows[0].count,
            1,
          );
          assert.equal(
            (
              await db.query(
                "select count(*) from payments where order_id=$1",
                [pending.id],
              )
            ).rows[0].count,
            1,
          );
          assert.equal(
            (
              await db.query(
                "select count(*) from payment_events where order_id=$1 and status='paid'",
                [pending.id],
              )
            ).rows[0].count,
            1,
          );
        } finally {
          globalThis.fetch = originalFetch;
          delete globalThis.hardeningDb;
        }
      }),
  );
});
