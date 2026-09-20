// Read-only remote readiness check; output contains no environment values or messages.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { createClient } from "@supabase/supabase-js";
const env = parseEnv(readFileSync(".env.local", "utf8"));
const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const c = createClient(env.NEXT_PUBLIC_SUPABASE_URL, key, {
  auth: { persistSession: false },
});
const [notes, categories, drafts, feedback, schemaResponse] = await Promise.all(
  [
    c.from("notes").select("id,slug,published").eq("published", true).limit(1),
    c.from("categories").select("id", { count: "exact" }).limit(1),
    c.from("notes").select("id").eq("published", false).limit(1),
    c.from("feedback").select("id").limit(1),
    fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Accept: "application/openapi+json",
      },
      signal: AbortSignal.timeout(15000),
    }),
  ],
);
let hasSubmitFeedback = null;
if (schemaResponse.ok) {
  const schema = await schemaResponse.json();
  hasSubmitFeedback = Boolean(schema.paths?.["/rpc/submit_feedback"]);
}
// HEAD cannot execute a volatile write function. 405 confirms the submission RPC
// exists while refusing to run it; no feedback is submitted by this check.
const feedbackHead = await c.rpc(
  "submit_feedback",
  {
    p_category: "note_request",
    p_name: null,
    p_email: null,
    p_message: "",
  },
  { head: true },
);
if (feedbackHead.status === 405) hasSubmitFeedback = true;
console.log(
  JSON.stringify(
    {
      localPublicVariables: [
        "NEXT_PUBLIC_SUPABASE_URL",
        "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
        "NEXT_PUBLIC_CONTACT_EMAIL",
      ].filter((name) => Boolean(env[name])),
      notesSchemaReady: !notes.error,
      notesErrorCode: notes.error?.code,
      categoriesReady: !categories.error,
      categoriesErrorCode: categories.error?.code,
      categoryCount: categories.count,
      anonymousDraftRows: drafts.data?.length ?? null,
      anonymousFeedbackRows: feedback.data?.length ?? null,
      feedbackReadErrorCode: feedback.error?.code,
      feedbackSubmissionFunctionAvailable: hasSubmitFeedback,
      schemaInspectionStatus: schemaResponse.status,
      feedbackReadOnlyProbeStatus: feedbackHead.status,
      feedbackReadOnlyProbeCode: feedbackHead.error?.code,
    },
    null,
    2,
  ),
);
