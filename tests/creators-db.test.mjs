import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
const owner = "00000000-0000-4000-8000-000000000001",
  customer = "00000000-0000-4000-8000-000000000002",
  other = "00000000-0000-4000-8000-000000000003";
test("creator marketplace: isolated authorization, moderation and existing content", async (t) => {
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
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb,unique(bucket_id,name));
 alter table storage.objects enable row level security;
 create policy broad_existing_storage on storage.objects for all to anon,authenticated using(true) with check(true);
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

  const scalar = async (sql, args = []) =>
    (await db.query(sql, args)).rows[0]?.value;
  const apply = () =>
    db.query("select save_creator_profile($1,$2,$3,$4)", [
      "Handwritten Tutor",
      "Practical interview notes for developers",
      "Java, SQL",
      "",
    ]);
  const review = (id, status) =>
    db.query("select review_creator($1,$2,$3)", [id, status, "Reviewed"]);
  const reject = async (sql, args = []) =>
    assert.rejects(() => db.query(sql, args));
  let noteId;
  let note;
  const pdf = customer + "/00000000-0000-4000-8000-000000000010.pdf";
  await t.test(
    "legacy notes remain public and creator fields are backward compatible",
    async () => {
      await identity("anon");
      assert.equal(
        await scalar("select count(*)::int value from notes where published"),
        1,
      );
      await reject("select pdf_path from notes");
      await reject("select * from creator_profiles");
      await reject(
        "select save_creator_profile('No','Not allowed bio','Java','')",
      );
    },
  );
  await t.test(
    "normal user applies once and cannot self-promote or directly write profile",
    async () => {
      await identity("authenticated", customer);
      await apply();
      await apply();
      assert.equal(
        await scalar("select count(*)::int value from creator_profiles"),
        1,
      );
      assert.equal(
        await scalar("select status value from creator_profiles"),
        "pending",
      );
      await reject("update profiles set role='creator'");
      await reject("update creator_profiles set status='approved'");
      await reject("select review_creator($1,'approved','')", [customer]);
      await reject("select get_creator_note('1')");
      await reject("select creator_upload_limit()");
    },
  );
  await t.test(
    "admin approves; creator is never admin; private application RLS isolates users",
    async () => {
      await identity("authenticated", other);
      assert.equal(
        await scalar("select count(*)::int value from creator_profiles"),
        0,
      );
      await apply();
      await identity("authenticated", owner);
      await review(customer, "approved");
      await review(other, "approved");
      await identity("authenticated", customer);
      assert.equal(await scalar("select is_creator() value"), true);
      assert.equal(await scalar("select is_admin() value"), false);
      assert.equal(await scalar("select role value from profiles"), "creator");
      await reject("select payment_admin_report('production')");
      assert.equal(
        await scalar("select count(*)::int value from site_settings"),
        0,
      );
      assert.equal(
        await scalar("select count(*)::int value from creator_profiles"),
        1,
      );
      await reject("select set_pdf_upload_limit(100)");
    },
  );
  await t.test(
    "creator storage is restricted to own namespace and PDFs stay private",
    async () => {
      await identity("authenticated", customer);
      await db.query(
        "insert into storage.objects(bucket_id,name,metadata) values('notes-pdfs',$1,$2)",
        [pdf, { size: 1000, mimetype: "application/pdf" }],
      );
      await reject(
        "insert into storage.objects(bucket_id,name) values('notes-pdfs',$1)",
        [other + "/bad.pdf"],
      );
      assert.equal(
        (
          await db.query(
            "update storage.objects set metadata='{}' where name=$1 returning id",
            [pdf],
          )
        ).rows.length,
        0,
      );
      assert.equal(
        await scalar(
          "select count(*)::int value from storage.objects where bucket_id='notes-pdfs'",
        ),
        1,
      );
      await identity("authenticated", other);
      assert.equal(
        await scalar(
          "select count(*)::int value from storage.objects where name=$1",
          [pdf],
        ),
        0,
      );
    },
  );
  await t.test(
    "creator save derives ownership and ignores self-approval/publish fields",
    async () => {
      await identity("authenticated", customer);
      const category = await scalar("select id value from categories limit 1");
      note = {
        title: "Creator Java",
        slug: "creator-java",
        short_description: "Notes",
        description: "Handwritten Java notes",
        category_id: category,
        original_price: 39,
        discounted_price: 29,
        page_count: 10,
        difficulty: "Beginner",
        experience_level: "All Levels",
        topics: ["Java"],
        pdf_path: pdf,
        cover_path: null,
        cover_source: null,
        public_preview_page_count: 0,
        locked_preview_page_count: 0,
        published: true,
        featured: true,
        popular: true,
        creator_id: other,
        moderation_status: "approved",
      };
      noteId = await scalar("select save_creator_note(null,$1,'[]') value", [
        note,
      ]);
      const own = await scalar("select get_creator_note($1) value", [noteId]);
      assert.equal(own.creator_id, customer);
      assert.equal(own.published, false);
      assert.equal(own.featured, false);
      assert.equal(own.moderation_status, "pending_review");
      assert.equal(
        (
          await db.query(
            "update notes set published=true where id::text=$1 returning id",
            [noteId],
          )
        ).rows.length,
        0,
      );
      assert.equal(
        await scalar("select published value from notes where id::text=$1", [
          noteId,
        ]),
        false,
      );
      await reject("select review_creator_note($1,'approved','')", [noteId]);
      await reject("select save_marketplace_note(null,$1,'[]')", [note]);
      await reject("select save_creator_note(null,$1,'[]')", [
        {
          ...note,
          slug: "stolen-pdf",
          pdf_path: other + "/00000000-0000-4000-8000-000000000010.pdf",
        },
      ]);
    },
  );
  await t.test(
    "cross-creator draft reads/edits and private PDF metadata are denied",
    async () => {
      await identity("authenticated", other);
      assert.equal(
        await scalar("select get_creator_note($1) value", [noteId]),
        null,
      );
      assert.equal(
        await scalar(
          "select count(*)::int value from notes where id::text=$1",
          [noteId],
        ),
        0,
      );
      await reject("select save_creator_note($1,$2,'[]')", [noteId, note]);
      await reject("select pdf_path from notes");
      await identity("anon");
      assert.equal(
        await scalar(
          "select count(*)::int value from notes where slug='creator-java'",
        ),
        0,
      );
    },
  );
  await t.test(
    "admin rejection, creator revision, and approval gate public sales",
    async () => {
      await identity("authenticated", owner);
      await db.query(
        "select review_creator_note($1,'rejected','Improve clarity')",
        [noteId],
      );
      await identity("authenticated", customer);
      assert.equal(
        (await scalar("select get_creator_note($1) value", [noteId]))
          .rejection_reason,
        "Improve clarity",
      );
      await scalar("select save_creator_note($1,$2,'[]') value", [
        noteId,
        note,
      ]);
      assert.equal(
        await scalar(
          "select moderation_status value from notes where id::text=$1",
          [noteId],
        ),
        "pending_review",
      );
      await identity("authenticated", owner);
      await db.query("select review_creator_note($1,'approved','')", [noteId]);
      await identity("anon");
      assert.equal(
        await scalar(
          "select count(*)::int value from notes where slug='creator-java' and published",
        ),
        1,
      );
      assert.equal(
        (
          await db.query(
            "select * from public_note_creators(array['creator-java'])",
          )
        ).rows[0].display_name,
        "Handwritten Tutor",
      );
      await identity("authenticated", customer);
      await reject("select save_creator_note($1,$2,'[]')", [noteId, note]);
      await db.query("delete from storage.objects where name=$1", [pdf]);
      assert.equal(
        await scalar(
          "select count(*)::int value from storage.objects where name=$1",
          [pdf],
        ),
        1,
      );
    },
  );
  await t.test(
    "creator purchase uses unchanged verified-payment authority; creators cannot read buyers",
    async () => {
      await identity("service_role");
      const order = await scalar(
        "select reserve_payment_order($1,'creator-java','production','buyer@example.test',null) value",
        [other],
      );
      await db.query(
        "select record_verified_payment($1,'production',$2,'creator-order',$3,29,'INR','PAID','creator-payment','SUCCESS','creator-event')",
        [order.id, order.merchant_order_id, other],
      );
      await identity("authenticated", other);
      assert.equal(
        (await db.query("select * from my_payment_library('production')")).rows
          .length,
        1,
      );
      await identity("authenticated", customer);
      assert.equal(await scalar("select count(*)::int value from orders"), 0);
      assert.equal(
        await scalar("select count(*)::int value from purchases"),
        0,
      );
      await identity("authenticated", owner);
      await db.query(
        "select review_creator_note($1,'rejected','Requires correction')",
        [noteId],
      );
      await identity("authenticated", customer);
      await reject("select save_creator_note($1,$2,'[]')", [noteId, note]);
    },
  );
  await t.test(
    "suspension removes new sales and creator privileges; reapproval does not republish",
    async () => {
      await identity("authenticated", owner);
      await review(customer, "suspended");
      await identity("authenticated", customer);
      assert.equal(await scalar("select is_creator() value"), false);
      await reject("select get_creator_note($1)", [noteId]);
      await assert.rejects(apply);
      await identity("anon");
      assert.equal(
        await scalar(
          "select count(*)::int value from notes where slug='creator-java'",
        ),
        0,
      );
      await identity("authenticated", owner);
      await review(customer, "approved");
      assert.equal(
        await scalar("select published value from notes where id::text=$1", [
          noteId,
        ]),
        false,
      );
    },
  );
  await t.test(
    "existing buyer library survives creator suspension or moderation",
    async () => {
      await identity("authenticated", other);
      const rows = (
        await db.query("select * from my_payment_library('production')")
      ).rows;
      assert.equal(rows.length, 1);
      assert.equal(rows[0].note_slug, "creator-java");
    },
  );
  await t.test(
    "status, ownership constraints and role validation reject invalid states",
    async () => {
      await identity("postgres");
      await reject("update creator_profiles set status='anything'");
      await reject("update profiles set role='vendor'");
      await reject("update notes set creator_id=$1 where id::text=$2", [
        other,
        noteId,
      ]);
      await reject(
        "update notes set moderation_status='anything' where id::text=$1",
        [noteId],
      );
      await reject(
        "update notes set moderation_status='pending_review',published=true where id::text=$1",
        [noteId],
      );
    },
  );
  await t.test(
    "existing admin upload and private library protections remain",
    async () => {
      await identity("authenticated", owner);
      const id = await scalar(
        "select save_marketplace_note(null,$1,'[]') value",
        [{ ...note, slug: "admin-regression" }],
      );
      const adminNote = await scalar("select get_admin_note($1) value", [id]);
      assert.equal(adminNote.creator_id, null);
      assert.equal(adminNote.published, true);
      await identity("authenticated", customer);
      assert.equal(
        (await db.query("select * from my_payment_library('production')")).rows
          .length,
        0,
      );
      await reject("select get_admin_note($1)", [id]);
      await reject(
        "select reserve_payment_order($1,'creator-java','production','x@example.test',null)",
        [customer],
      );
      await identity("anon");
      assert.equal(
        await scalar(
          "select count(*)::int value from storage.objects where bucket_id='notes-pdfs'",
        ),
        0,
      );
    },
  );
});
