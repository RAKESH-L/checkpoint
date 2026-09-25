import { createClient } from "@/utils/supabase/server";
import { safeReturnTo } from "@/lib/payments/validation";
import { authLink } from "@/lib/auth-input";
import { authOrigin } from "@/lib/auth-urls";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const next = safeReturnTo(params.get("next")) || "/library";
  const recovery = params.get("flow") === "recovery";
  const destination = recovery ? authLink("/reset-password", next) : next;
  let valid = false;
  try {
    if (!params.has("error")) {
      const supabase = await createClient();
      const code = params.get("code");
      const tokenHash = params.get("token_hash");
      const type = params.get("type");
      // Default Supabase links and Google use PKCE. Optional email templates
      // use one-time token hashes so email links also work on another device.
      if (code && code.length <= 2048 && !tokenHash) {
        const flowId = params.get("sb_flow_id");
        const { data, error } = await supabase.auth.exchangeCodeForSession(
          code,
          flowId ? { flowId } : undefined,
        );
        valid = !error && !!data.session;
      } else if (
        tokenHash &&
        tokenHash.length <= 2048 &&
        !code &&
        type === (recovery ? "recovery" : "signup")
      ) {
        const { data, error } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type,
        });
        valid = !error && !!data.session;
      }
    }
  } catch {
    /* Never expose codes, tokens, or raw provider errors. */
  }
  const failed = new URL(
    authLink(recovery ? "/forgot-password" : "/login", next),
    authOrigin(),
  );
  failed.searchParams.set("error", "auth-link");
  return new Response(null, {
    status: 303,
    headers: {
      Location: valid
        ? new URL(destination, authOrigin()).toString()
        : failed.toString(),
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
