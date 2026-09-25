"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import type { ActionState } from "@/types/marketplace";
import { safeReturnTo } from "@/lib/payments/validation";
import { validEmail, passwordError } from "@/lib/auth-input";
import { authCallbackUrl } from "@/lib/auth-urls";
export async function signIn(
  _previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const email = String(form.get("email") || "").trim();
  const password = String(form.get("password") || "");
  if (!validEmail(email) || !password || password.length > 256)
    return { error: "Enter a valid email and password." };
  let isAdmin = false;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error || !data.user)
      return {
        error: "We couldn’t sign you in. Check your credentials and try again.",
      };
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", data.user.id)
      .maybeSingle();
    isAdmin = profile?.role === "admin";
  } catch {
    return {
      error: "Sign-in is temporarily unavailable. Please try again later.",
    };
  }
  redirect(safeReturnTo(form.get("next")) || (isAdmin ? "/admin" : "/library"));
}
export async function signUp(
  _previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const name = String(form.get("name") || "").trim();
  const email = String(form.get("email") || "").trim();
  const password = String(form.get("password") || "");
  if (name.length < 2 || name.length > 80)
    return { error: "Enter a name between 2 and 80 characters." };
  if (!validEmail(email)) return { error: "Enter a valid email address." };
  const invalidPassword = passwordError(
    password,
    String(form.get("confirmPassword") || ""),
  );
  if (invalidPassword) return { error: invalidPassword };
  let authenticated = false;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        // Never accept role or arbitrary metadata from the browser.
        data: { full_name: name },
        emailRedirectTo: authCallbackUrl(form.get("next")),
      },
    });
    if (error)
      return {
        error:
          "We couldn't create your account. Try again later, or sign in if you already have an account. Use a strong, unique password.",
      };
    authenticated = !!data.session;
  } catch {
    return {
      error:
        "Account creation is temporarily unavailable. Please try again later.",
    };
  }
  if (authenticated) redirect(safeReturnTo(form.get("next")) || "/library");
  return {
    success:
      "Check your email to verify your account. If you already have an account, sign in or reset your password.",
  };
}
export async function forgotPassword(
  _previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const email = String(form.get("email") || "").trim();
  if (!validEmail(email)) return { error: "Enter a valid email address." };
  try {
    const supabase = await createClient();
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: authCallbackUrl(form.get("next"), true),
    });
  } catch {
    /* Keep the same response for unknown accounts and provider errors. */
  }
  return {
    success:
      "If an account exists for this email, we've sent password reset instructions. If nothing arrives, wait a few minutes and try again.",
  };
}
export async function resetPassword(
  _previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const password = String(form.get("password") || "");
  const invalidPassword = passwordError(
    password,
    String(form.get("confirmPassword") || ""),
  );
  if (invalidPassword) return { error: invalidPassword };
  try {
    const supabase = await createClient();
    const { data, error: userError } = await supabase.auth.getUser();
    if (userError || !data.user)
      return {
        error:
          "This reset link has expired. Request a new password reset email.",
      };
    const { error } = await supabase.auth.updateUser({ password });
    if (error)
      return {
        error:
          "We couldn't update your password. Use a different strong password or request a new reset link.",
      };
    return {
      success:
        "Your password has been updated. You can now continue to Checkpoint.",
    };
  } catch {
    return {
      error:
        "Password reset is temporarily unavailable. Please try again later.",
    };
  }
}
export async function googleSignIn(
  _previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  if (process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED !== "true")
    return { error: "Google sign-in is not available yet. Please use email." };
  let destination: string;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: authCallbackUrl(form.get("next")),
        skipBrowserRedirect: true,
      },
    });
    if (error || !data.url)
      return {
        error: "Google sign-in is temporarily unavailable. Please use email.",
      };
    destination = data.url;
  } catch {
    return {
      error: "Google sign-in is temporarily unavailable. Please use email.",
    };
  }
  redirect(destination);
}
export async function signOut() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error("Unable to sign out. Please try again.");
  redirect("/login");
}
