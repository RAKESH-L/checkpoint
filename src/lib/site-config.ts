export const siteConfig = {
  brandName: "Checkpoint",
  legalOwnerName: "Lokesh Rakesh",
  businessType: "Individual / Sole Owner",
  supportEmail:
    process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() ||
    "checkpoint.needhelp@gmail.com",
  supportPhone: null,
  businessAddress: null,
  country: "India",
  websiteUrl:
    process.env.NEXT_PUBLIC_SITE_URL ||
    "https://checkpoint-sigma-three.vercel.app",
  legalLastUpdated: "21 September 2026",
} as const;

export const legalOwnershipStatement = `${siteConfig.brandName} is owned and operated by ${siteConfig.legalOwnerName}.`;

export const policyLinks = [
  ["/terms", "Terms & Conditions"],
  ["/privacy", "Privacy Policy"],
  ["/refund-policy", "Refund & Cancellation Policy"],
  ["/delivery-policy", "Digital Delivery Policy"],
  ["/disclaimer", "Disclaimer"],
] as const;
