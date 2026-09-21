import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
const owner = "00000000-0000-4000-8000-000000000001";
const reader = "00000000-0000-4000-8000-000000000002";
test("migrations preserve sample data and enforce marketplace authorization", async (t) => {
  const db = new PGlite({ extensions: { pg_trgm } });
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create schema storage; create schema extensions;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth,storage to anon,authenticated;
    grant execute on function auth.uid() to anon,authenticated;
    create table public.notes(id bigint generated always as identity primary key,title text not null,description text,price numeric,page_count integer,published boolean default false,created_at timestamptz default now());
    insert into public.notes(title,description,price,page_count,published) values('Spring Boot Interview Notes','Practical backend notes',15,45,true);
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant select,insert,update,delete on storage.objects to anon,authenticated;
    create function storage.foldername(text) returns text[] language sql immutable as $$ select (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1] $$;
    -- Simulate a pre-existing overly broad storage policy.
    create policy broad_existing_storage on storage.objects for all to anon,authenticated using(true) with check(true);
    insert into auth.users values('${owner}'),('${reader}');
  `);
  await db.exec(
    await readFile(
      new URL("../supabase/migrations/001_marketplace.sql", import.meta.url),
      "utf8",
    ),
  );
  await db.exec(
    await readFile(
      new URL("../supabase/migrations/002_storage.sql", import.meta.url),
      "utf8",
    ),
  );
  await db.exec(`update public.profiles set role='admin' where id='${owner}';`);
  const identity = async (role, id = "") => {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    await db.exec(`set role ${role}`);
  };
  const rejected = async (sql, args = []) =>
    assert.rejects(() => db.query(sql, args));
  await t.test("original sample and categories survive", async () => {
    const { rows } = await db.query(
      "select id,title,price,page_count,published,slug from public.notes",
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].id, 1);
    assert.equal(Number(rows[0].price), 15);
    assert.equal(rows[0].page_count, 45);
    assert.equal(rows[0].published, true);
    assert.equal(rows[0].slug, "spring-boot-interview-notes");
    assert.equal((await db.query("select * from categories")).rows.length, 17);
  });
  await t.test("only one owner can be provisioned", async () => {
    await rejected("update profiles set role='admin' where id=$1", [reader]);
  });
  let noteId;
  const payload = {
    title: "Concurrency Notes",
    slug: "concurrency-notes",
    short_description: "Threading",
    description: "Safe parallel work",
    category_id: (await db.query("select id from categories limit 1")).rows[0]
      .id,
    price: 15.25,
    page_count: 10,
    difficulty: "Advanced",
    experience_level: "4+ Years",
    topics: ["Deadlocks", "Thread safety"],
    pdf_path: `${owner}/sample.pdf`,
    cover_path: null,
    published: false,
    featured: true,
    popular: false,
  };
  await t.test("owner can atomically create draft and previews", async () => {
    await identity("authenticated", owner);
    noteId = (
      await db.query(
        "select public.save_marketplace_note(null,$1::jsonb,$2::jsonb) id",
        [JSON.stringify(payload), JSON.stringify([`${owner}/preview.png`])],
      )
    ).rows[0].id;
    assert.ok(noteId);
    assert.equal((await db.query("select * from notes")).rows.length, 2);
    assert.match(
      (await db.query("select search_text from notes where id=$1", [noteId]))
        .rows[0].search_text,
      /Deadlocks/,
    );
  });
  await t.test(
    "anonymous users cannot read drafts, profiles, or mutate content",
    async () => {
      await identity("anon");
      assert.equal((await db.query("select * from notes")).rows.length, 1);
      assert.equal(
        (await db.query("select * from note_previews")).rows.length,
        0,
      );
      await rejected("select * from profiles");
      await rejected("update notes set published=true");
      await rejected(
        "select public.save_marketplace_note(null,$1::jsonb,'[]'::jsonb)",
        [JSON.stringify(payload)],
      );
    },
  );
  await t.test(
    "regular accounts cannot self-promote or manage notes",
    async () => {
      await identity("authenticated", reader);
      assert.equal((await db.query("select * from profiles")).rows.length, 1);
      assert.equal((await db.query("select * from notes")).rows.length, 1);
      await rejected("update profiles set role='admin' where id=$1", [reader]);
      await rejected(
        "insert into categories(name,slug) values('Unauthorized','unauthorized')",
      );
      await rejected(
        "select public.save_marketplace_note(null,$1::jsonb,'[]'::jsonb)",
        [JSON.stringify(payload)],
      );
      assert.equal(
        (await db.query("delete from notes returning id")).rows.length,
        0,
      );
    },
  );
  await t.test(
    "private PDF access survives a broad older storage policy",
    async () => {
      await identity("authenticated", owner);
      await db.query(
        "insert into storage.objects(bucket_id,name) values('notes-pdfs',$1),('note-previews',$2)",
        [`${owner}/sample.pdf`, `${owner}/sample.png`],
      );
      await identity("anon");
      assert.equal(
        (
          await db.query(
            "select * from storage.objects where bucket_id='notes-pdfs'",
          )
        ).rows.length,
        0,
      );
      assert.equal(
        (
          await db.query(
            "select * from storage.objects where bucket_id='note-previews'",
          )
        ).rows.length,
        1,
      );
      await rejected(
        "insert into storage.objects(bucket_id,name) values('note-previews','bad.png')",
      );
      await identity("authenticated", reader);
      assert.equal(
        (
          await db.query(
            "select * from storage.objects where bucket_id='notes-pdfs'",
          )
        ).rows.length,
        0,
      );
      await rejected(
        "insert into storage.objects(bucket_id,name) values('notes-pdfs',$1)",
        [`${reader}/bad.pdf`],
      );
    },
  );
  await t.test(
    "published content and previews become visible; unpublish revokes reads",
    async () => {
      await identity("authenticated", owner);
      await db.query("update notes set published=true where id=$1", [noteId]);
      await identity("anon");
      assert.equal((await db.query("select * from notes")).rows.length, 2);
      assert.equal(
        (await db.query("select * from note_previews")).rows.length,
        1,
      );
      await identity("authenticated", owner);
      await db.query("update notes set published=false where id=$1", [noteId]);
      await identity("anon");
      assert.equal((await db.query("select * from notes")).rows.length, 1);
      assert.equal(
        (await db.query("select * from note_previews")).rows.length,
        0,
      );
    },
  );
  await t.test(
    "slug edits preserve preview references and invalid saves roll back",
    async () => {
      await identity("authenticated", owner);
      await db.query("update notes set slug='new-concurrency' where id=$1", [
        noteId,
      ]);
      assert.equal(
        (await db.query("select note_slug from note_previews")).rows[0]
          .note_slug,
        "new-concurrency",
      );
      await rejected(
        "select public.save_marketplace_note($1,$2::jsonb,'[]'::jsonb)",
        [noteId, JSON.stringify({ ...payload, price: -1 })],
      );
      assert.equal(
        (await db.query("select slug from notes where id=$1", [noteId])).rows[0]
          .slug,
        "new-concurrency",
      );
      assert.equal(
        (await db.query("select * from note_previews")).rows.length,
        1,
      );
    },
  );
  await t.test(
    "category deletion is restricted; note deletion cascades previews",
    async () => {
      await identity("authenticated", owner);
      await rejected("delete from categories where id=$1", [
        payload.category_id,
      ]);
      await db.query("delete from notes where id=$1", [noteId]);
      assert.equal(
        (await db.query("select * from note_previews")).rows.length,
        0,
      );
    },
  );

  await t.test(
    "004 preserves price data, protects PDF metadata and atomically saves typed previews",
    async () => {
      await db.exec("reset role");
      await db.exec(
        await readFile(
          new URL("../supabase/migrations/003_feedback.sql", import.meta.url),
          "utf8",
        ),
      );
      await db.exec(
        await readFile(
          new URL(
            "../supabase/migrations/004_pricing_and_pdf_previews.sql",
            import.meta.url,
          ),
          "utf8",
        ),
      );
      const sample = (
        await db.query(
          "select original_price,discounted_price,price,published from notes where id=1",
        )
      ).rows[0];
      assert.equal(Number(sample.original_price), 15);
      assert.equal(Number(sample.discounted_price), 15);
      assert.equal(Number(sample.price), 15);
      assert.equal(sample.published, true);
      await identity("authenticated", owner);
      const updated = {
        ...payload,
        slug: "priced-note",
        original_price: 20,
        discounted_price: 15,
        public_preview_page_count: 2,
        locked_preview_page_count: 2,
        cover_source: null,
      };
      const previews = Array.from({ length: 4 }, (_, i) => ({
        page_number: i + 1,
        preview_type: i < 2 ? "public" : "locked",
        storage_path: `${owner}/page-${i + 1}${i < 2 ? "" : "-locked"}.webp`,
      }));
      const save = async (value = updated, images = previews, id = null) =>
        (
          await db.query(
            "select save_marketplace_note($1,$2::jsonb,$3::jsonb) id",
            [id, JSON.stringify(value), JSON.stringify(images)],
          )
        ).rows[0].id;
      const id = await save();
      const row = (await db.query("select get_admin_note($1) note", [id]))
        .rows[0].note;
      assert.equal(row.pdf_path, payload.pdf_path);
      assert.equal(row.previews.length, 4);
      assert.equal(row.previews[2].preview_type, "locked");
      assert.equal(Number(row.price), 15);
      assert.equal(Number(row.original_price), 20);
      for (const patch of [
        { discounted_price: 21 },
        { discounted_price: 0 },
        { original_price: -1 },
        { public_preview_page_count: -1 },
        { page_count: 3 },
        { page_count: null },
      ])
        await assert.rejects(() =>
          save({ ...updated, ...patch }, previews, id),
        );
      await assert.rejects(() =>
        save(
          updated,
          [...previews.slice(0, 3), { ...previews[3], preview_type: "public" }],
          id,
        ),
      );
      assert.equal(
        (await db.query("select get_admin_note($1) note", [id])).rows[0].note
          .previews.length,
        4,
      );
      await save(
        { ...updated, original_price: 15.25, discounted_price: 15.25 },
        previews,
        id,
      );
      await identity("anon");
      assert.equal((await db.query("select id from notes")).rows.length, 1);
      await rejected("select pdf_path from notes");
      await rejected("select * from notes");
      await rejected("select get_admin_note($1)", [id]);
      assert.equal(
        (await db.query("select * from note_previews")).rows.length,
        0,
      );
      assert.equal(
        (
          await db.query(
            "select * from storage.objects where bucket_id='notes-pdfs'",
          )
        ).rows.length,
        0,
      );
      await identity("authenticated", reader);
      await rejected("select pdf_path from notes");
      await rejected("select get_admin_note($1)", [id]);
      await assert.rejects(() => save(updated, previews, id));
      await identity("authenticated", owner);
      await db.query("update notes set published=true where id=$1", [id]);
      await identity("anon");
      assert.equal((await db.query("select id from notes")).rows.length, 2);
      assert.equal(
        (await db.query("select * from note_previews")).rows.length,
        4,
      );
      await identity("authenticated", owner);
      await db.query("delete from notes where id=$1", [id]);
      assert.equal(
        (await db.query("select * from note_previews")).rows.length,
        0,
      );
    },
  );

  await t.test(
    "005 synchronizes admin limits atomically without touching existing files",
    async () => {
      await db.exec("reset role");
      await db.exec(
        await readFile(
          new URL(
            "../supabase/migrations/005_configurable_pdf_upload_limit.sql",
            import.meta.url,
          ),
          "utf8",
        ),
      );
      const beforeNotes = (
        await db.query("select id,price,pdf_path from notes order by id")
      ).rows;
      await db.exec("alter table storage.objects add column metadata jsonb");
      await db.query(
        "insert into storage.objects(bucket_id,name,metadata) values('notes-pdfs',$1,$2::jsonb)",
        [
          `${owner}/existing-80mb.pdf`,
          JSON.stringify({ size: 80 * 1024 * 1024 }),
        ],
      );
      const beforeFiles = (
        await db.query("select * from storage.objects order by id")
      ).rows;
      const imageBuckets = (
        await db.query(
          "select id,file_size_limit,public from storage.buckets where id<>'notes-pdfs' order by id",
        )
      ).rows;
      assert.equal(
        (await db.query("select pdf_upload_limit_mb from site_settings"))
          .rows[0].pdf_upload_limit_mb,
        25,
      );
      await identity("authenticated", owner);
      const check = async (limit) => {
        assert.equal(
          (await db.query("select set_pdf_upload_limit($1) result", [limit]))
            .rows[0].result,
          limit,
        );
        assert.equal(
          (await db.query("select pdf_upload_limit_mb from site_settings"))
            .rows[0].pdf_upload_limit_mb,
          limit,
        );
        await db.exec("reset role");
        const bucket = (
          await db.query(
            "select public,file_size_limit from storage.buckets where id='notes-pdfs'",
          )
        ).rows[0];
        assert.equal(bucket.public, false);
        assert.equal(Number(bucket.file_size_limit), limit * 1024 * 1024);
        await identity("authenticated", owner);
      };
      for (const value of [25, 65, 100, 90, 25]) await check(value);
      for (const value of [0, -1, 101, null])
        await rejected("select set_pdf_upload_limit($1)", [value]);
      await rejected("select set_pdf_upload_limit('not-a-number')");
      await rejected(
        "update site_settings set pdf_upload_limit_mb=100 where id=1",
      );
      await identity("authenticated", reader);
      assert.equal(
        (await db.query("select * from site_settings")).rows.length,
        0,
      );
      await rejected("select set_pdf_upload_limit(65)");
      await rejected("update site_settings set pdf_upload_limit_mb=65");
      await identity("anon");
      await rejected("select set_pdf_upload_limit(65)");
      await rejected("select * from site_settings");
      await db.exec("reset role");
      assert.deepEqual(
        (await db.query("select id,price,pdf_path from notes order by id"))
          .rows,
        beforeNotes,
      );
      assert.deepEqual(
        (await db.query("select * from storage.objects order by id")).rows,
        beforeFiles,
      );
      assert.deepEqual(
        (
          await db.query(
            "select id,file_size_limit,public from storage.buckets where id<>'notes-pdfs' order by id",
          )
        ).rows,
        imageBuckets,
      );
      assert.equal(
        (await db.query("select pdf_upload_limit_mb from site_settings"))
          .rows[0].pdf_upload_limit_mb,
        25,
      );
      // A second-record failure must roll back the setting change too.
      await db.exec(
        "create function storage.reject_bucket_update() returns trigger language plpgsql as $$ begin raise exception 'simulated bucket failure'; end $$; create trigger test_bucket_failure before update on storage.buckets for each row execute function storage.reject_bucket_update();",
      );
      await identity("authenticated", owner);
      await rejected("select set_pdf_upload_limit(65)");
      assert.equal(
        (await db.query("select pdf_upload_limit_mb from site_settings"))
          .rows[0].pdf_upload_limit_mb,
        25,
      );
      await db.exec(
        "reset role; drop trigger test_bucket_failure on storage.buckets; drop function storage.reject_bucket_update();",
      );
    },
  );
  await db.close();
});
