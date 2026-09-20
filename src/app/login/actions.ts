"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import type { ActionState } from "@/types/marketplace";
export async function signIn(
  _previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const email = String(form.get("email") || "").trim();
  const password = String(form.get("password") || "");
  if (!email || email.length > 254 || !password || password.length > 256)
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
  redirect(isAdmin ? "/admin" : "/library");
}
export async function signOut() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error("Unable to sign out. Please try again.");
  redirect("/login");
}
