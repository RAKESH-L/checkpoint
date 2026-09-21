import { PolicyPage, policyMetadata } from "@/components/legal/policy-page";
export const metadata = policyMetadata("delivery-policy");
export default function Page() {
  return <PolicyPage slug="delivery-policy" />;
}
