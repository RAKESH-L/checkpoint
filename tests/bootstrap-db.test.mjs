import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";

const bootstrap = (
  await readFile("supabase/bootstrap/checkpoint_fresh_setup.sql", "utf8")
).replace(/\r\n/g, "\n");
const files = (await readdir("supabase/migrations"))
  .filter((f) => /^00[1-8]_.*\.sql$/.test(f))
  .sort();
const sources = await Promise.all(
  files.map(async (f) =>
    (await readFile(`supabase/migrations/${f}`, "utf8")).replace(/\r\n/g, "\n"),
  ),
);
const baseline = `create table public.notes (
  id bigint generated always as identity primary key,
  title text not null,
  description text,
  price numeric,
  page_count integer,
  published boolean default false,
  created_at timestamptz default now()
);

alter table public.notes enable row level security;`;

// Same local Supabase substitutes as the existing creator/payment DB tests.
// No URLs, environment credentials, network connections, or persistent DB files.
async function fresh(t) {
  const db = new PGlite({ extensions: { pg_trgm } });
  t.after(() => db.close());
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage; create schema extensions;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth,storage to anon,authenticated;
    grant execute on function auth.uid() to anon,authenticated;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb,unique(bucket_id,name));
    alter table storage.objects enable row level security;
    grant select,insert,update,delete on storage.objects to anon,authenticated;
    create function storage.foldername(text) returns text[] language sql immutable as $$ select (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1] $$;
  `);
  return db;
}

const schemas = "('public','auth','storage','extensions')";
const queries = {
  relations: `select n.nspname,c.relname,c.relkind,c.relpersistence,c.relrowsecurity,c.relforcerowsecurity,pg_get_userbyid(c.relowner) owner,c.relacl::text from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ${schemas}`,
  columns: `select n.nspname,c.relname,a.attname,a.attnum,format_type(a.atttypid,a.atttypmod) type,a.attnotnull,a.attidentity,a.attgenerated,a.attacl::text,pg_get_expr(d.adbin,d.adrelid) default_expr from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum where n.nspname in ${schemas} and a.attnum>0 and not a.attisdropped`,
  constraints: `select n.nspname,c.conname,c.conrelid::regclass::text relation,c.contype,c.convalidated,c.condeferrable,c.condeferred,pg_get_constraintdef(c.oid) definition from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname in ${schemas}`,
  indexes: `select schemaname,tablename,indexname,indexdef from pg_indexes where schemaname in ${schemas}`,
  policies: `select * from pg_policies where schemaname in ${schemas}`,
  functions: `select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) arguments,pg_get_function_result(p.oid) result,pg_get_functiondef(p.oid) definition,p.proacl::text,pg_get_userbyid(p.proowner) owner from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ${schemas}`,
  triggers: `select n.nspname,c.relname,t.tgname,t.tgenabled,pg_get_triggerdef(t.oid) definition from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname in ${schemas} and not t.tgisinternal`,
  schemaGrants: `select nspname,nspacl::text,pg_get_userbyid(nspowner) owner from pg_namespace where nspname in ${schemas}`,
  tableGrants: `select * from information_schema.table_privileges where table_schema in ${schemas}`,
  columnGrants: `select * from information_schema.column_privileges where table_schema in ${schemas}`,
  routineGrants: `select routine_schema,routine_name,grantor,grantee,privilege_type,is_grantable from information_schema.routine_privileges where routine_schema in ${schemas}`,
  sequences: `select schemaname,sequencename,sequenceowner,data_type,start_value,min_value,max_value,increment_by,cycle,cache_size,last_value from pg_sequences where schemaname in ${schemas}`,
  categories: "select name,slug,description from public.categories",
  settings:
    "select id,pdf_upload_limit_mb,updated_by from public.site_settings",
  buckets: "select * from storage.buckets",
};
const sorted = (rows) =>
  rows
    .map((row) =>
      JSON.stringify(row, (_, value) =>
        typeof value === "bigint" ? value.toString() : value,
      ),
    )
    .sort();

test("bootstrap preserves all eight migration sources verbatim and in order", () => {
  assert.equal(files.length, 8);
  let position = bootstrap.indexOf(baseline);
  assert.ok(position > 0);
  for (const source of sources) {
    const next = bootstrap.indexOf(source, position);
    assert.ok(next > position);
    assert.equal(bootstrap.indexOf(source, next + source.length), -1);
    position = next + source.length;
  }
});

test("fresh bootstrap matches baseline plus sequential 001-008", async (t) => {
  const sequential = await fresh(t);
  const installed = await fresh(t);
  await sequential.exec(baseline);
  for (const source of sources) await sequential.exec(source);
  await installed.exec(bootstrap);
  for (const [name, query] of Object.entries(queries)) {
    assert.deepEqual(
      sorted((await installed.query(query)).rows),
      sorted((await sequential.query(query)).rows),
      name,
    );
  }
  // Random category UUIDs and installation timestamps intentionally differ.
  // Check their validity separately; compare all semantic seed values above.
  assert.equal(
    (
      await installed.query(
        "select count(*)::int n from categories where id is not null and created_at is not null",
      )
    ).rows[0].n,
    17,
  );
  assert.equal(
    (
      await installed.query(
        "select count(*)::int n from site_settings where updated_at is not null",
      )
    ).rows[0].n,
    1,
  );
  for (const name of [
    "notes",
    "profiles",
    "note_previews",
    "feedback",
    "orders",
    "payments",
    "purchases",
    "payment_events",
    "creator_profiles",
  ]) {
    assert.deepEqual(
      (await installed.query(`select * from public.${name}`)).rows,
      [],
    );
    assert.deepEqual(
      (await sequential.query(`select * from public.${name}`)).rows,
      [],
    );
  }
  const before = (
    await installed.query("select * from categories order by slug")
  ).rows;
  await assert.rejects(
    installed.exec(bootstrap),
    /Checkpoint bootstrap aborted: database is not empty/,
  );
  assert.deepEqual(
    (await installed.query("select * from categories order by slug")).rows,
    before,
  );
});

test("preflight rejects occupied projects before creating anything", async (t) => {
  const cases = [
    ...[
      "notes",
      "profiles",
      "categories",
      "orders",
      "payments",
      "purchases",
      "creator_profiles",
      "note_previews",
      "feedback",
      "site_settings",
      "payment_events",
    ].map((name) => [
      `table ${name}`,
      `create table public.${name}(sentinel text); insert into public.${name} values ('preserve me');`,
    ]),
    [
      "existing users",
      "insert into auth.users values('00000000-0000-4000-8000-000000000001')",
    ],
    [
      "existing bucket",
      "insert into storage.buckets(id,name) values('notes-pdfs','preserve me')",
    ],
    [
      "existing object",
      "insert into storage.objects(bucket_id,name) values('notes-pdfs','preserve.pdf')",
    ],
    [
      "existing RPC",
      "create function public.is_admin() returns boolean language sql as 'select false'",
    ],
    [
      "existing policy",
      "create policy checkpoint_samples_read on storage.objects for select using(true)",
    ],
  ];
  const db = await fresh(t);
  for (const [name, setup] of cases) {
    await t.test(name, async () => {
      await db.exec("begin");
      try {
        await db.exec(setup);
        const before = {};
        for (const [key, query] of Object.entries(queries).filter(
          ([key]) => !["categories", "settings"].includes(key),
        ))
          before[key] = sorted((await db.query(query)).rows);
        const rowsBefore = {};
        const tables = (
          await db.query(
            "select schemaname,tablename from pg_tables where schemaname in ('public','auth','storage')",
          )
        ).rows;
        for (const { schemaname, tablename } of tables)
          rowsBefore[`${schemaname}.${tablename}`] = sorted(
            (await db.query(`select * from ${schemaname}.${tablename}`)).rows,
          );
        await db.exec("savepoint guard_test");
        await assert.rejects(
          db.exec(bootstrap),
          /Checkpoint bootstrap aborted: database is not empty/,
        );
        await db.exec("rollback to savepoint guard_test");
        for (const [key, expected] of Object.entries(before))
          assert.deepEqual(
            sorted((await db.query(queries[key])).rows),
            expected,
            key,
          );
        for (const [table, expected] of Object.entries(rowsBefore))
          assert.deepEqual(
            sorted((await db.query(`select * from ${table}`)).rows),
            expected,
            table,
          );
      } finally {
        await db.exec("rollback");
      }
    });
  }
});

test("preflight fails closed for missing prerequisites or RLS-filtered Auth access", async (t) => {
  const db = await fresh(t);
  await db.exec("begin; alter table auth.users rename to missing_users;");
  await assert.rejects(
    db.exec(bootstrap),
    /required Supabase Auth\/Storage tables are missing/,
  );
  await db.exec("rollback");
  await db.exec(
    "alter table auth.users enable row level security; grant select on auth.users to authenticated; set role authenticated;",
  );
  await assert.rejects(db.exec(bootstrap), /privileged SQL Editor role/);
  await db.exec("reset role");
  assert.equal(
    (await db.query("select to_regclass('public.notes') name")).rows[0].name,
    null,
  );
});
