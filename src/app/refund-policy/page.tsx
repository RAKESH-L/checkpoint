import { PolicyPage, policyMetadata } from "@/components/legal/policy-page";
export const metadata = policyMetadata("refund-policy");
export default function Page() {
  return <PolicyPage slug="refund-policy" />;
}
