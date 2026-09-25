import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForm } from "@/components/auth/auth-form";
import { getViewer } from "@/lib/auth";
import { authLink } from "@/lib/auth-input";
import { safeReturnTo } from "@/lib/payments/validation";
export const metadata = {
  title: "Reset password",
  robots: { index: false, follow: false },
};
export default async function ResetPassword({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const next = safeReturnTo((await searchParams).next) || "";
  const viewer = await getViewer();
  return (
    <AuthShell
      title="Choose a new password"
      description="Use a strong, unique password to keep your Checkpoint account secure."
      next={next}
    >
      {viewer ? (
        <AuthForm mode="reset" next={next} />
      ) : (
        <div className="space-y-4">
          <p role="alert" className="text-sm leading-6 text-slate-600">
            Open the link in your password reset email to continue. If it has
            expired, request a new one.
          </p>
          <Link
            className="btn-primary w-full"
            href={authLink("/forgot-password", next)}
          >
            Request a reset link
          </Link>
        </div>
      )}
    </AuthShell>
  );
}
