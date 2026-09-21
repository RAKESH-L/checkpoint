import { PolicyPage, policyMetadata } from "@/components/legal/policy-page";
export const metadata = policyMetadata("privacy");
export default function Page() {
  return <PolicyPage slug="privacy" />;
}
