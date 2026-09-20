import { createClient } from "@supabase/supabase-js";
const c = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);
const results = await Promise.all([
  c
    .from("notes")
    .select("id,title,price,page_count,published")
    .eq("published", true)
    .limit(1),
  c.from("categories").select("id,name,slug", { count: "exact" }).limit(1),
  c.from("notes").select("id,slug,featured,topics").limit(1),
]);
for (const [i, result] of results.entries())
  console.log(
    JSON.stringify({
      resource: i === 0 ? "notes" : "categories",
      status: result.status,
      error: result.error?.message,
      code: result.error?.code,
      data: result.data,
      count: result.count,
    }),
  );
