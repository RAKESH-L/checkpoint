import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForm } from "@/components/auth/auth-form";
import { safeReturnTo } from "@/lib/payments/validation";
export const metadata = {
  title: "Forgot password",
  robots: { index: false, follow: false },
};
export default async function ForgotPassword({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const next = safeReturnTo(params.next) || "";
  return (
    <AuthShell
      title="Let's get you back in"
      description="Enter your email and we'll help you reset your password."
      next={next}
    >
      {params.error === "auth-link" && (
        <p role="alert" className="mb-5 text-sm text-red-700">
          This reset link is invalid or expired. Request a new link below.
        </p>
      )}
      <AuthForm mode="forgot" next={next} />
    </AuthShell>
  );
}
