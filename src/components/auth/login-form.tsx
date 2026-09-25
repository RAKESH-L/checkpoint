import { AuthForm } from "./auth-form";
export function LoginForm({
  next = "",
  googleEnabled = false,
}: {
  next?: string;
  googleEnabled?: boolean;
}) {
  return <AuthForm mode="signin" next={next} googleEnabled={googleEnabled} />;
}
