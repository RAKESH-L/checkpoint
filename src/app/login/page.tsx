import { LoginForm } from "@/components/auth/login-form";
import { AuthShell } from "@/components/auth/auth-shell";
import { safeReturnTo } from "@/lib/payments/validation";
export const metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const next = safeReturnTo(params.next) || "";
  return (
    <AuthShell
      title="Welcome back"
      description="Sign in to pick up where you left off. Your notes and next opportunity are waiting."
      mode="signin"
      next={next}
    >
      {params.error === "auth-link" && (
        <p
          role="alert"
          className="mb-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900"
        >
          This sign-in link is invalid or expired. Try signing in again. For an
          email link, use the same browser where you requested it, or request a
          new link.
        </p>
      )}
      <LoginForm
        next={next}
        googleEnabled={process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true"}
      />
    </AuthShell>
  );
}
