import { readFile, readdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
export const admin = "00000000-0000-4000-8000-000000000001";
export const creator = "00000000-0000-4000-8000-000000000002";
export const other = "00000000-0000-4000-8000-000000000003";
export async function payoutDatabase(
  t,
  { beforePhase2 = false, throughMigration = Infinity } = {},
) {
  const db = new PGlite({ extensions: { pg_trgm } });
  t.after(() => db.close());
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage; create schema extensions;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth,storage to anon,authenticated;
    grant execute on function auth.uid() to anon,authenticated;
    create table public.notes(id bigint generated always as identity primary key,title text not null,description text,price numeric,page_count integer,published boolean default false,created_at timestamptz default now());
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb,unique(bucket_id,name));
    alter table storage.objects enable row level security;
    grant select,insert,update,delete on storage.objects to anon,authenticated;
    create function storage.foldername(text) returns text[] language sql immutable as $$ select (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1] $$;
    insert into auth.users values('${admin}'),('${creator}'),('${other}');`);
  for (const file of (await readdir("supabase/migrations"))
    .filter(
      (f) =>
        f.endsWith(".sql") &&
        Number(f.slice(0, 3)) <= (beforePhase2 ? 8 : throughMigration),
    )
    .sort())
    await db.exec(await readFile("supabase/migrations/" + file, "utf8"));
  if (!beforePhase2 && throughMigration >= 11)
    await db.exec(
      "update creator_payout_runtime set environment='sandbox' where id=1",
    );
  await db.exec(`update profiles set role='admin' where id='${admin}'; update profiles set role='creator' where id in ('${creator}','${other}');
    insert into creator_profiles(user_id,display_name,bio,expertise,status) values('${creator}','Creator One','Handwritten interview notes','Java','approved'),('${other}','Creator Two','Handwritten database notes','SQL','approved');
    insert into notes(title,slug,price,original_price,discounted_price,published,pdf_path,creator_id,moderation_status) values('Creator Note','creator-note',100,100,100,true,'${creator}/fixture.pdf','${creator}','approved'),('Admin Note','admin-note',100,100,100,true,'${admin}/fixture.pdf',null,'admin_managed');`);
  const scalar = async (sql, args = []) =>
    (await db.query(sql, args)).rows[0]?.value;
  const identity = async (role, id = "") => {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    await db.exec("set role " + role);
  };
  const order = async (slug = "creator-note", environment = "sandbox") => {
    await identity("postgres");
    const user = randomUUID();
    await db.query("insert into auth.users values($1)", [user]);
    await identity("service_role");
    return scalar(
      "select reserve_payment_order($1,$2,$3,'fixture@example.test',null) value",
      [user, slug, environment],
    );
  };
  const verify = (o, event = randomUUID()) =>
    scalar(
      "select record_verified_payment($1,$2,$3,$4,$5,$8,'INR','PAID',$6,'SUCCESS',$7) value",
      [
        o.id,
        o.environment,
        o.merchant_order_id,
        "provider_" + o.id,
        o.user_id,
        "payment_" + o.id,
        event,
        o.amount,
      ],
    );
  const earning = (o) =>
    scalar(
      "select to_jsonb(e) value from creator_earnings e where order_id=$1",
      [o.id],
    );
  const policy = async (commission = 1733, hold = 0) => {
    await identity("authenticated", admin);
    await db.query("select set_creator_payout_policy($1,$2)", [
      commission,
      hold,
    ]);
    await identity("service_role");
  };
  const method = async (value = "pg_payouts") => {
    await identity("authenticated", creator);
    await db.query("select save_payout_method($1,'2026-09-28-v1',true)", [
      value,
    ]);
    await identity("service_role");
  };
  const beneficiary = async () => {
    const b = await scalar(
      "select begin_creator_beneficiary($1,'1234') value",
      [creator],
    );
    await db.query("select record_creator_beneficiary($1,'VERIFIED')", [b.id]);
    return b;
  };
  const reserve = (e) =>
    scalar("select reserve_creator_payout($1) value", [e.id]);
  const adjust = (o, amount, reference = randomUUID()) =>
    db.query("select record_creator_adjustment($1,$2,$3,$4,'refund')", [
      o.id,
      o.environment,
      reference,
      amount,
    ]);
  const transfer = (p, status, code = status, event = randomUUID()) =>
    db.query("select record_creator_transfer($1,$2,$3,$4,$5)", [
      p.transfer_reference,
      "cf_" + p.id,
      status,
      code,
      event,
    ]);
  const rpc = {
    async rpc(name, args) {
      try {
        return {
          data: await scalar(
            `select ${name}(${Object.keys(args)
              .map((key, i) => `${key} => $${i + 1}`)
              .join(",")}) value`,
            Object.values(args),
          ),
          error: null,
        };
      } catch (error) {
        return { data: null, error };
      }
    },
  };
  return {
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
    adjust,
    transfer,
    rpc,
  };
}
