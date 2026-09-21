import { LoginForm } from "@/components/auth/login-form";
import { BrandLogo } from "@/components/brand/brand-logo";
export const metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};
export default function Login() {
  return (
    <div className="site-container section-space">
      <div className="mx-auto max-w-md">
        <BrandLogo className="mb-8 w-56" />
        <p className="eyebrow">Welcome back</p>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">
          Your next chapter awaits.
        </h1>
        <p className="mb-8 mt-4 text-sm leading-7 text-slate-600">
          Sign in to your existing account. New account registration and online
          purchases are coming soon.
        </p>
        <div className="panel">
          <LoginForm />
        </div>
      </div>
    </div>
  );
}
