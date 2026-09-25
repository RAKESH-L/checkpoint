"use client";
import Link from "next/link";
import { useActionState, useState, type ChangeEvent } from "react";
import {
  signIn,
  signUp,
  forgotPassword,
  resetPassword,
  googleSignIn,
} from "@/app/login/actions";
import { authLink, MIN_PASSWORD_LENGTH } from "@/lib/auth-input";
import { safeReturnTo } from "@/lib/payments/validation";
export type AuthMode = "signin" | "signup" | "forgot" | "reset";
const actions = {
  signin: signIn,
  signup: signUp,
  forgot: forgotPassword,
  reset: resetPassword,
};
const labels = {
  signin: "Sign in",
  signup: "Create account",
  forgot: "Send reset instructions",
  reset: "Update password",
};
function GoogleButton({ next }: { next: string }) {
  const [state, action, pending] = useActionState(googleSignIn, {});
  return (
    <>
      <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
        <span className="h-px flex-1 bg-slate-200" />
        or
        <span className="h-px flex-1 bg-slate-200" />
      </div>
      <form action={action}>
        <input type="hidden" name="next" value={next} />
        <button disabled={pending} className="btn-secondary w-full">
          {pending ? "Connecting..." : "Continue with Google"}
        </button>
        {state.error && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {state.error}
          </p>
        )}
      </form>
    </>
  );
}
export function AuthForm({
  mode,
  next = "",
  googleEnabled = false,
}: {
  mode: AuthMode;
  next?: string;
  googleEnabled?: boolean;
}) {
  const [state, action, pending] = useActionState(actions[mode], {});
  const [visible, setVisible] = useState(false);
  const [fields, setFields] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const bind = (name: keyof typeof fields) => ({
    value: fields[name],
    onChange: (event: ChangeEvent<HTMLInputElement>) =>
      setFields((current) => ({ ...current, [name]: event.target.value })),
  });
  const newPassword = mode === "signup" || mode === "reset";
  return (
    <>
      <form action={action} className="space-y-5">
        <input type="hidden" name="next" value={next} />
        {!state.success && mode === "signup" && (
          <label className="field-label">
            Name
            <input
              className="field mt-2"
              name="name"
              {...bind("name")}
              required
              minLength={2}
              maxLength={80}
              autoComplete="name"
            />
          </label>
        )}
        {!state.success && mode !== "reset" && (
          <label className="field-label">
            Email address
            <input
              className="field mt-2"
              type="email"
              name="email"
              {...bind("email")}
              required
              maxLength={254}
              autoComplete="email"
              placeholder="you@example.com"
            />
          </label>
        )}
        {!state.success && mode !== "forgot" && (
          <>
            <label className="field-label">
              {mode === "reset" ? "New password" : "Password"}
              <input
                className="field mt-2"
                name="password"
                {...bind("password")}
                type={visible ? "text" : "password"}
                required
                minLength={newPassword ? MIN_PASSWORD_LENGTH : undefined}
                maxLength={256}
                autoComplete={newPassword ? "new-password" : "current-password"}
                aria-describedby={newPassword ? "password-help" : undefined}
              />
            </label>
            {newPassword && (
              <>
                <p
                  id="password-help"
                  className="text-xs leading-5 text-slate-500"
                >
                  Use at least 12 characters. A unique passphrase works well.
                </p>
                <label className="field-label">
                  Confirm password
                  <input
                    className="field mt-2"
                    name="confirmPassword"
                    {...bind("confirmPassword")}
                    type={visible ? "text" : "password"}
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                    maxLength={256}
                    autoComplete="new-password"
                  />
                </label>
              </>
            )}
            <button
              type="button"
              aria-pressed={visible}
              onClick={() => setVisible(!visible)}
              className="text-sm font-medium text-indigo-700 underline underline-offset-4"
            >
              {visible ? "Hide password" : "Show password"}
            </button>
          </>
        )}
        {state.error && (
          <p
            role="alert"
            className="rounded-xl bg-red-50 p-3 text-sm text-red-700"
          >
            {state.error}
          </p>
        )}
        {state.success && (
          <p
            role="status"
            className="rounded-xl bg-emerald-50 p-4 text-sm leading-6 text-emerald-800"
          >
            {state.success}
          </p>
        )}
        {!state.success && (
          <button disabled={pending} className="btn-primary w-full">
            {pending ? "Please wait..." : labels[mode]}
          </button>
        )}
      </form>
      {state.success && mode === "reset" && (
        <Link
          className="btn-primary mt-5 w-full"
          href={safeReturnTo(next) || "/library"}
        >
          Continue
        </Link>
      )}
      {(mode === "signin" || mode === "signup") && googleEnabled && (
        <GoogleButton next={next} />
      )}
      <div className="mt-6 space-y-3 text-center text-sm text-slate-600">
        {mode === "signin" ? (
          <>
            <p>
              <Link
                className="font-medium text-indigo-700 underline"
                href={authLink("/forgot-password", next)}
              >
                Forgot password?
              </Link>
            </p>
            <p>
              New to Checkpoint?{" "}
              <Link
                className="font-semibold text-indigo-700 underline"
                href={authLink("/signup", next)}
              >
                Create your account
              </Link>
            </p>
          </>
        ) : (
          <Link
            className="font-medium text-indigo-700 underline"
            href={authLink("/login", next)}
          >
            Back to Sign In
          </Link>
        )}
      </div>
    </>
  );
}
