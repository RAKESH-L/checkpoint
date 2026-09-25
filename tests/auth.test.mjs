import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const next = "/notes/python-coding-intermediate?checkout=1";
const stubs = {
  "server-only": "",
  "next/navigation":
    'export function redirect(location){throw Object.assign(new Error("redirect"),{location})}',
  react: "export const cache=fn=>fn;",
  "@/utils/supabase/server":
    "export const createClient=async()=>globalThis.authFixture.db;",
};
async function load(file) {
  const result = await build({
    entryPoints: [file],
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    plugins: [
      {
        name: "auth-stubs",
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
      Buffer.from(result.outputFiles[0].text).toString("base64")
  );
}
const actions = await load("src/app/login/actions.ts");
const callback = await load("src/app/auth/callback/route.ts");
const auth = await load("src/lib/auth.ts");
const { safeReturnTo } = await load("src/lib/payments/validation.ts");
let f;
beforeEach(() => {
  process.env.NEXT_PUBLIC_SITE_URL = "https://checkpoint-sandbox.vercel.app";
  process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED = "false";
  f = globalThis.authFixture = {
    calls: [],
    session: null,
    user: { id: "customer" },
    role: "user",
    error: null,
  };
  const method =
    (name) =>
    async (...args) => {
      f.calls.push({ name, args });
      return {
        data: {
          user: f.user,
          session: f.session,
          url: "https://project.supabase.co/auth/v1/authorize?provider=google",
        },
        error: f.error,
      };
    };
  f.db = {
    auth: Object.fromEntries(
      [
        "signUp",
        "signInWithPassword",
        "resetPasswordForEmail",
        "getUser",
        "updateUser",
        "signInWithOAuth",
        "exchangeCodeForSession",
        "verifyOtp",
        "signOut",
      ].map((n) => [n, method(n)]),
    ),
    from() {
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        async maybeSingle() {
          return { data: { role: f.role } };
        },
      };
    },
  };
});
function form(overrides = {}) {
  const data = new FormData();
  for (const [k, v] of Object.entries({
    name: "  New Customer  ",
    email: "  customer@example.test ",
    password: "unique passphrase 123",
    confirmPassword: "unique passphrase 123",
    next,
    ...overrides,
  }))
    data.set(k, v);
  return data;
}
async function redirected(fn, location) {
  await assert.rejects(fn, (e) => e.location === location);
}
test("signup rejects invalid email, short name, short password and mismatched confirmation before provider", async () => {
  for (const values of [
    { email: "bad" },
    { name: "x" },
    { password: "short", confirmPassword: "short" },
    { confirmPassword: "different password" },
  ])
    assert.ok((await actions.signUp({}, form(values))).error);
  assert.equal(f.calls.length, 0);
});
test("signup sends only trimmed name metadata; browser cannot choose admin", async () => {
  const result = await actions.signUp(
    {},
    form({ role: "admin", isAdmin: "true" }),
  );
  assert.match(result.success, /Check your email/);
  const input = f.calls[0].args[0];
  assert.deepEqual(input.options.data, { full_name: "New Customer" });
  assert.equal(input.email, "customer@example.test");
  const url = new URL(input.options.emailRedirectTo);
  assert.equal(url.origin, "https://checkpoint-sandbox.vercel.app");
  assert.equal(url.pathname, "/auth/callback");
  assert.equal(url.searchParams.get("next"), next);
});
test("signup without session waits for verification; authenticated signup resumes checkout", async () => {
  assert.ok((await actions.signUp({}, form())).success);
  f.session = {};
  await redirected(() => actions.signUp({}, form()), next);
});
test("existing password sign-in resumes safe checkout and preserves admin default", async () => {
  await redirected(() => actions.signIn({}, form()), next);
  f.role = "admin";
  await redirected(() => actions.signIn({}, form({ next: "" })), "/admin");
});
test("customer sign-in defaults to Library and hides provider internals", async () => {
  await redirected(
    () => actions.signIn({}, form({ next: "https://evil.example" })),
    "/library",
  );
  f.error = { message: "internal details" };
  assert.doesNotMatch(
    (await actions.signIn({}, form())).error,
    /internal details/,
  );
});
test("strict next allowlist accepts marketplace destinations and rejects redirects", () => {
  for (const value of [next, "/library", "/"])
    assert.equal(safeReturnTo(value), value);
  for (const value of [
    "https://evil.example",
    "//evil.example",
    "javascript:alert(1)",
    "/\\evil.example",
    "/%2f%2fevil.example",
    "/admin",
    "/notes/test?checkout=1&next=https://evil.example",
    "/library#evil",
    null,
  ])
    assert.equal(safeReturnTo(value), null);
});
test("Google disabled fails closed without contacting provider", async () => {
  assert.ok((await actions.googleSignIn({}, form())).error);
  assert.equal(f.calls.length, 0);
});
test("Google starts SSR PKCE flow preserving checkout", async () => {
  process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED = "true";
  await redirected(
    () => actions.googleSignIn({}, form()),
    "https://project.supabase.co/auth/v1/authorize?provider=google",
  );
  const input = f.calls[0].args[0];
  assert.equal(input.provider, "google");
  assert.equal(
    new URL(input.options.redirectTo).searchParams.get("next"),
    next,
  );
  assert.equal(input.options.skipBrowserRedirect, true);
});
test("Google/PKCE callback exchanges code and preserves safe next with no cache", async () => {
  f.session = {};
  const response = await callback.GET(
    new Request(
      "https://untrusted-host.test/auth/callback?code=fixture&next=" +
        encodeURIComponent(next),
    ),
  );
  assert.equal(response.status, 303);
  assert.equal(
    response.headers.get("location"),
    "https://checkpoint-sandbox.vercel.app" + next,
  );
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.equal(f.calls[0].name, "exchangeCodeForSession");
});
test("callback rejects external next and provider failures without token leaks", async () => {
  f.session = {};
  let response = await callback.GET(
    new Request(
      "https://app.test/auth/callback?code=fixture&next=//evil.example",
    ),
  );
  assert.equal(
    response.headers.get("location"),
    "https://checkpoint-sandbox.vercel.app/library",
  );
  f.error = {};
  response = await callback.GET(
    new Request(
      "https://app.test/auth/callback?code=secret-fixture&next=" +
        encodeURIComponent(next),
    ),
  );
  const url = new URL(response.headers.get("location"));
  assert.equal(url.pathname, "/login");
  assert.equal(url.searchParams.get("next"), next);
  assert.ok(!url.toString().includes("secret-fixture"));
});
test("email token hash verification supports signup and recovery with checkout intent", async () => {
  f.session = {};
  for (const recovery of [false, true]) {
    const url = new URL("https://app.test/auth/callback");
    url.searchParams.set("next", next);
    url.searchParams.set("token_hash", "one-time-fixture");
    url.searchParams.set("type", recovery ? "recovery" : "signup");
    if (recovery) url.searchParams.set("flow", "recovery");
    const result = await callback.GET(new Request(url));
    const target = new URL(result.headers.get("location"));
    assert.equal(
      target.pathname,
      recovery ? "/reset-password" : "/notes/python-coding-intermediate",
    );
    if (recovery) assert.equal(target.searchParams.get("next"), next);
  }
  assert.ok(f.calls.every((c) => c.name === "verifyOtp"));
});
test("invalid callback type and conflicting credentials never verify", async () => {
  for (const query of [
    "token_hash=fixture&type=invite",
    "code=fixture&token_hash=fixture&type=signup",
    "error=denied&code=fixture",
  ]) {
    await callback.GET(new Request("https://app.test/auth/callback?" + query));
  }
  assert.equal(f.calls.length, 0);
});
test("forgot password validates email and gives identical known/unknown/error response", async () => {
  assert.ok((await actions.forgotPassword({}, form({ email: "bad" }))).error);
  const first = await actions.forgotPassword({}, form());
  f.error = { message: "user not found" };
  assert.deepEqual(await actions.forgotPassword({}, form()), first);
  const url = new URL(f.calls[0].args[1].redirectTo);
  assert.equal(url.searchParams.get("flow"), "recovery");
  assert.equal(url.searchParams.get("next"), next);
});
test("reset validates confirmation and requires an authenticated identity", async () => {
  assert.ok(
    (await actions.resetPassword({}, form({ confirmPassword: "no" }))).error,
  );
  assert.equal(f.calls.length, 0);
  f.user = null;
  assert.ok((await actions.resetPassword({}, form())).error);
  assert.ok(!f.calls.some((c) => c.name === "updateUser"));
  f.user = { id: "customer" };
  assert.ok((await actions.resetPassword({}, form())).success);
  assert.deepEqual(f.calls.find((c) => c.name === "updateUser").args[0], {
    password: "unique passphrase 123",
  });
});
test("customer cannot access admin; admin remains authorized", async () => {
  await redirected(() => auth.requireAdmin(), "/access-denied");
  f.role = "admin";
  assert.equal((await auth.requireAdmin()).user.id, "customer");
  f.user = null;
  await redirected(() => auth.requireAdmin(), "/login");
});
test("logout calls Supabase and returns to sign in", async () => {
  await redirected(() => actions.signOut(), "/login");
  assert.equal(f.calls[0].name, "signOut");
});

test("PKCE recovery forwards the SDK flow id and returns to reset with checkout next", async () => {
  f.session = {};
  const url = new URL("https://app.test/auth/callback");
  url.searchParams.set("code", "fixture-code");
  url.searchParams.set("sb_flow_id", "fixture-flow-1234");
  url.searchParams.set("flow", "recovery");
  url.searchParams.set("next", next);
  const response = await callback.GET(new Request(url));
  assert.deepEqual(f.calls[0].args, [
    "fixture-code",
    { flowId: "fixture-flow-1234" },
  ]);
  const target = new URL(response.headers.get("location"));
  assert.equal(target.pathname, "/reset-password");
  assert.equal(target.searchParams.get("next"), next);
});
