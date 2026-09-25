import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForm } from "@/components/auth/auth-form";
import { safeReturnTo } from "@/lib/payments/validation";
export const metadata = {
  title: "Create account",
  robots: { index: false, follow: false },
};
export default async function Signup({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const next = safeReturnTo((await searchParams).next) || "";
  return (
    <AuthShell
      title="Make your next move"
      description="Create your free account to keep your purchased notes together and prepare at your own pace."
      mode="signup"
      next={next}
    >
      <AuthForm
        mode="signup"
        next={next}
        googleEnabled={process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true"}
      />
    </AuthShell>
  );
}
