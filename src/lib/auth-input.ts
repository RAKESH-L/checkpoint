import { safeReturnTo } from "./payments/validation";

export const MIN_PASSWORD_LENGTH = 12;
export function validEmail(value: string) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
export function passwordError(password: string, confirmation: string) {
  if (password.length < MIN_PASSWORD_LENGTH || password.length > 256)
    return "Use a password between 12 and 256 characters.";
  if (password !== confirmation) return "Your passwords do not match.";
  return null;
}
export function authLink(path: string, next: unknown) {
  const destination = safeReturnTo(next);
  return destination ? `${path}?next=${encodeURIComponent(destination)}` : path;
}
