"use client";
import { useActionState } from "react";
import { signIn } from "@/app/login/actions";
export function LoginForm() {
  const [state, action, pending] = useActionState(signIn, {});
  return (
    <form action={action} className="space-y-5">
      <label className="field-label">
        Email address
        <input
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          className="field mt-2"
          placeholder="you@example.com"
        />
      </label>
      <label className="field-label">
        Password
        <input
          name="password"
          type="password"
          required
          maxLength={256}
          autoComplete="current-password"
          className="field mt-2"
        />
      </label>
      {state.error && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 p-3 text-sm text-red-700"
        >
          {state.error}
        </p>
      )}
      <button disabled={pending} className="btn-primary w-full">
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
