import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const output = await build({
  entryPoints: ["src/lib/notes.ts"],
  bundle: true,
  write: false,
  platform: "node",
  format: "esm",
  plugins: [
    {
      name: "server-stubs",
      setup(b) {
        b.onResolve(
          { filter: /^(server-only|react|@\/utils\/supabase\/server)$/ },
          (a) => ({ path: a.path, namespace: "stub" }),
        );
        b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({
          contents:
            a.path === "server-only"
              ? ""
              : a.path === "react"
                ? "export const cache=fn=>fn;"
                : "export const createClient=async()=>globalThis.categoryTestClient;",
          loader: "js",
        }));
      },
    },
  ],
});
const { getCategories } = await import(
  `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
);
test("categories count only explicit permitted IDs and published notes without row-limit truncation", async () => {
  const calls = [];
  globalThis.categoryTestClient = {
    from(table) {
      const call = { table };
      calls.push(call);
      return {
        select(fields, options) {
          call.fields = fields;
          call.options = options;
          return this;
        },
        order(name) {
          call.order = name;
          return Promise.resolve({
            data: [
              {
                id: "java",
                name: "Java",
                slug: "java",
                description: "",
                created_at: "",
              },
            ],
            error: null,
          });
        },
        eq(key, value) {
          call[key] = value;
          return this;
        },
        then(resolve) {
          assert.equal(call.fields, "id");
          assert.equal(call.published, true);
          return Promise.resolve({ count: 2500, error: null }).then(resolve);
        },
      };
    },
  };
  const result = await getCategories();
  assert.equal(result.unavailable, false);
  assert.equal(result.categories[0].note_count, 2500);
  assert.equal(calls[0].fields, "id,name,slug,description,created_at");
  assert.deepEqual(calls[1].options, { count: "exact", head: true });
  assert.equal(calls[1].category_id, "java");
  delete globalThis.categoryTestClient;
});
