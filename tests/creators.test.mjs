import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
async function load(file, stubs = {}) {
  const result = await build({
    entryPoints: [file],
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    plugins: [
      {
        name: "server-only-stub",
        setup(b) {
          b.onResolve({ filter: /.*/ }, (a) =>
            Object.hasOwn(stubs, a.path)
              ? { path: a.path, namespace: "mock" }
              : null,
          );
          b.onLoad({ filter: /.*/, namespace: "mock" }, (a) => ({
            contents: stubs[a.path],
            loader: "js",
          }));
          b.onResolve({ filter: /^server-only$/ }, () => ({
            path: "empty",
            namespace: "stub",
          }));
          b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
            contents: "",
          }));
        },
      },
    ],
  });
  return import(
    "data:text/javascript;base64," +
      Buffer.from(result.outputFiles[0].text).toString("base64")
  );
}

const { creatorInput } = await load("src/lib/creator-input.ts");
test("creator application accepts only profile fields, ignores supplied IDs and roles", () => {
  const f = new FormData();
  f.set("display_name", " Tutor ");
  f.set("bio", "Practical handwritten notes");
  f.set("expertise", "SQL");
  f.set("role", "admin");
  f.set("user_id", "other");
  f.set("status", "approved");
  assert.deepEqual(creatorInput(f), {
    p_display_name: "Tutor",
    p_bio: "Practical handwritten notes",
    p_expertise: "SQL",
    p_experience: "",
  });
  f.set("bio", "x");
  assert.throws(() => creatorInput(f));
});
test("creator gate denies anonymous, normal, pending/suspended and admin identities", async () => {
  const mod = await load("src/lib/creators.ts", {
    "@/lib/auth":
      "export async function getViewer(){return globalThis.creatorViewer}",
    "next/navigation":
      "export function redirect(path){throw new Error('redirect:'+path)}",
    "@/utils/supabase/server":
      "export async function createClient(){return {rpc:async()=>({data:globalThis.creatorAllowed,error:null})}}",
  });
  for (const [viewer, allowed, destination] of [
    [null, false, "/login"],
    [{ user: { id: "user" }, isAdmin: false }, false, "/become-a-creator"],
    [{ user: { id: "admin" }, isAdmin: true }, true, "/become-a-creator"],
  ]) {
    globalThis.creatorViewer = viewer;
    globalThis.creatorAllowed = allowed;
    await assert.rejects(() => mod.requireCreator(), new RegExp(destination));
  }
  globalThis.creatorViewer = { user: { id: "creator" }, isAdmin: false };
  globalThis.creatorAllowed = true;
  assert.equal((await mod.requireCreator()).user.id, "creator");
});
test("creator cannot enter admin and customer still cannot enter admin", async () => {
  const mod = await load("src/lib/auth.ts", {
    react: "export const cache=f=>f",
    "next/navigation":
      "export function redirect(path){throw new Error('redirect:'+path)}",
    "@/utils/supabase/server": `export async function createClient(){return {auth:{getUser:async()=>({data:{user:{id:'creator'}},error:null})},from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{role:globalThis.testRole}})})})})}}`,
  });
  for (const role of ["creator", "user"]) {
    globalThis.testRole = role;
    await assert.rejects(() => mod.requireAdmin(), /access-denied/);
  }
  globalThis.testRole = "admin";
  assert.equal((await mod.requireAdmin()).user.id, "creator");
});
test("admin moderation actions authorize before database writes", async () => {
  const mod = await load("src/app/admin/creators/actions.ts", {
    "next/cache": "export function revalidatePath(){}",
    "@/lib/auth": `export async function requireAdmin(){if(!globalThis.reviewAdmin)throw new Error('Forbidden');return {supabase:{rpc:async(name,args)=>{globalThis.reviewCall={name,args};return {error:null}}}}}`,
  });
  const form = new FormData();
  form.set("id", "creator");
  form.set("status", "approved");
  globalThis.reviewAdmin = false;
  await assert.rejects(() => mod.reviewCreator({}, form), /Forbidden/);
  await assert.rejects(() => mod.reviewCreatorNote({}, form), /Forbidden/);
  globalThis.reviewAdmin = true;
  await mod.reviewCreator({}, form);
  assert.equal(globalThis.reviewCall.name, "review_creator");
  form.set("id", "1");
  await mod.reviewCreatorNote({}, form);
  assert.equal(globalThis.reviewCall.name, "review_creator_note");
  form.set("status", "rejected");
  await mod.reviewCreatorNote({}, form);
  assert.equal(globalThis.reviewCall.args.p_status, "rejected");
});

test("shared upload preserves admin publishing and forces creator review with trusted identity", async () => {
  const owner = "00000000-0000-4000-8000-000000000002";
  globalThis.uploadDb = {
    rpc: async (name, args) => {
      globalThis.uploadCall = { name, args };
      return { data: "10", error: null };
    },
    storage: {
      from: () => ({
        info: async () => ({
          data: { contentType: "application/pdf", size: 1000 },
          error: null,
        }),
        remove: async () => ({ error: null }),
      }),
    },
  };
  const mod = await load("src/lib/save-note.ts", {
    "next/cache": "export function revalidatePath(){}",
    "@/lib/auth": `export async function requireAdmin(){return {supabase:globalThis.uploadDb,user:{id:'${owner}'}}}`,
    "@/lib/creators": `export async function requireCreator(){return {supabase:globalThis.uploadDb,user:{id:'${owner}'}}};export async function getCreatorNote(){return null};export async function getCreatorUploadLimit(){return {limitMb:25}}`,
    "@/lib/admin": "export async function getAdminNote(){return null}",
    "@/lib/upload-settings":
      "export async function getPdfUploadSettings(){return {limitMb:25}}",
  });
  const form = () => {
    const f = new FormData();
    for (const [k, v] of Object.entries({
      title: "Creator note",
      slug: "creator-note",
      category_id: owner,
      original_price: "39",
      discounted_price: "29",
      page_count: "10",
      public_preview_page_count: "0",
      locked_preview_page_count: "0",
      difficulty: "Beginner",
      experience_level: "All Levels",
      topics: "Java",
      published: "on",
      featured: "on",
      popular: "on",
      creator_id: "attacker",
      pdf_path: owner + "/00000000-0000-4000-8000-000000000010.pdf",
      previews: "[]",
    }))
      f.set(k, v);
    return f;
  };
  assert.equal((await mod.saveNoteForWorkspace(form(), "admin")).id, "10");
  assert.equal(globalThis.uploadCall.name, "save_marketplace_note");
  assert.equal(globalThis.uploadCall.args.p_note.published, true);
  assert.equal((await mod.saveNoteForWorkspace(form(), "creator")).id, "10");
  assert.equal(globalThis.uploadCall.name, "save_creator_note");
  assert.equal(globalThis.uploadCall.args.p_note.published, false);
  assert.equal(globalThis.uploadCall.args.p_note.featured, false);
  assert.equal(globalThis.uploadCall.args.p_note.creator_id, undefined);
  const missing = form();
  missing.delete("pdf_path");
  assert.match(
    (await mod.saveNoteForWorkspace(missing, "creator")).error,
    /PDF/,
  );
  const other = form();
  other.set("id", "someone-elses-note");
  assert.match(
    (await mod.saveNoteForWorkspace(other, "creator")).error,
    /no longer exists/,
  );
  const stolen = form();
  stolen.set("pdf_path", "someone-else/file.pdf");
  assert.match(
    (await mod.saveNoteForWorkspace(stolen, "creator")).error,
    /Invalid upload/,
  );
});
