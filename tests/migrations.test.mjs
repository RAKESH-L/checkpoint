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
  await db.close();
});
