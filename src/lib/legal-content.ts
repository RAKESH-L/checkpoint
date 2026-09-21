export type Policy = {
  title: string;
  description: string;
  sections: { title: string; paragraphs: string[]; bullets?: string[] }[];
};
export const policies: Record<string, Policy> = {
  terms: {
    title: "Terms & Conditions",
    description:
      "The terms for using Checkpoint and its digital interview-preparation material.",
    sections: [
      {
        title: "Introduction & acceptance",
        paragraphs: [
          "Checkpoint is an independently operated Indian marketplace for affordable handwritten interview-preparation PDFs and software-learning resources. These terms explain how you may use our website and materials. By using the service, you agree to these terms. If you do not agree, please stop using it.",
        ],
      },
      {
        title: "Eligibility & account information",
        paragraphs: [
          "You must be legally able to enter into an agreement to make a purchase when checkout becomes available. If you are under 18, use the service with a parent or guardian's involvement and do not create an account or submit personal information independently. Provide accurate account information and keep it current. New account registration is Coming Soon.",
        ],
      },
      {
        title: "Digital products",
        paragraphs: [
          "Our products are digital PDF notes and educational resources, not physical goods. No courier, physical shipment, or cash on delivery is offered. Review the description, topics, page count, and sample pages before choosing a product.",
        ],
      },
      {
        title: "Pricing",
        paragraphs: [
          "Prices are displayed in INR. Where original and discounted prices are shown, the current discounted amount is clearly identified. Prices and offers may change for future orders. Applicable charges and the final total will be disclosed before payment when checkout is enabled.",
        ],
      },
      {
        title: "Payments — Coming Soon",
        paragraphs: [
          "Online purchases, payment collection, and paid downloads are not currently available. When enabled, payments may be processed by an authorized third-party payment provider under its terms. We do not claim live payment integration or gateway approval. Never send money to an unofficial account or share card details, passwords, or one-time passwords in support messages.",
        ],
      },
      {
        title: "Digital delivery",
        paragraphs: [
          "When purchases launch, access will follow successful server-side payment verification and creation of a purchase entitlement. The product will appear in My Library, or another clearly communicated authorized digital method will be used. A browser payment message alone does not establish an entitlement. See our Digital Delivery Policy.",
        ],
      },
      {
        title: "Personal-use license",
        paragraphs: [
          "Purchasing access will provide a non-transferable license for your own learning and interview preparation, subject to applicable law. It will not transfer copyright.",
        ],
        bullets: [
          "Do not resell, redistribute, forward PDFs, publicly upload material, or share paid access.",
          "Do not commercially reproduce substantial portions, remove ownership or watermark information, or create competing paid materials using copied Checkpoint content.",
          "Obtain permission from the relevant rights holder for uses outside this license.",
        ],
      },
      {
        title: "Intellectual property",
        paragraphs: [
          "Checkpoint and the relevant creators retain rights in their original materials and branding. Third-party names and trademarks belong to their owners. Nothing in these terms restricts uses expressly permitted by applicable law.",
        ],
      },
      {
        title: "Account responsibility & prohibited activities",
        paragraphs: [
          "Keep credentials private, take care of your account, and report suspected unauthorized access. We may restrict misuse or investigate suspected abuse while respecting applicable legal rights.",
        ],
        bullets: [
          "Do not bypass access restrictions or attempt unauthorized admin, account, or private-PDF access.",
          "Do not scrape or bulk-copy protected content, interfere with the service, or distribute malicious software.",
          "Do not attempt fraudulent payment, impersonation, unauthorized redistribution, or unlawful platform use.",
        ],
      },
      {
        title: "Availability & updates to notes",
        paragraphs: [
          "The website may be unavailable during maintenance or service incidents. Notes may be corrected or improved as technology changes. We do not promise uninterrupted availability or perpetual or lifetime updates. If a future paid product becomes inaccessible, contact support; applicable remedies remain available.",
        ],
      },
      {
        title: "Interview & employment outcomes",
        paragraphs: [
          "Materials support independent study. We do not guarantee exact interview questions, selection, job placement, a job offer, employment, salary, exam success, or recruitment results. Outcomes depend on many factors and the relevant decision-maker.",
        ],
      },
      {
        title: "Refunds & reasonable limits of liability",
        paragraphs: [
          "Our Refund & Cancellation Policy explains how verified digital-product and payment problems are handled. Use educational examples with judgment and verify important technical information. To the extent permitted by law, Checkpoint is not responsible for indirect losses such as missed job opportunities from reliance on study material. Nothing excludes liability or consumer remedies that cannot legally be excluded, including for defective, misdescribed, or undelivered products.",
        ],
      },
      {
        title: "Changes to terms & contact",
        paragraphs: [
          "We may revise these terms and update the fixed date on this page. Material changes will be communicated where appropriate. Use the support details below for questions or complaints.",
        ],
      },
    ],
  },
  privacy: {
    title: "Privacy Policy",
    description:
      "What Checkpoint collects, how it is used, and how to contact us about your information.",
    sections: [
      {
        title: "Information we collect",
        paragraphs: [
          "Information you provide may include your name, email, account identifiers, feedback, and contact or support messages. Do not submit sensitive identity documents, full card numbers, passwords, or one-time passwords.",
        ],
        bullets: [
          "Supabase handles authentication and account information.",
          "Hosting and security services may process IP addresses, device/browser details, request logs, and basic operational usage information.",
          "Order references, payment status, and purchase records may be collected when payments are enabled; no live checkout currently creates them.",
        ],
      },
      {
        title: "How information is used",
        paragraphs: [
          "We use information for authentication, account management, support, corrections, service improvement, fraud and abuse prevention, and applicable legal obligations. Future purchases will also require verified payment records and purchased-note access. We do not sell personal information.",
        ],
      },
      {
        title: "Authentication & necessary technologies",
        paragraphs: [
          "Supabase uses necessary session cookies or related browser storage to maintain authentication and protect restricted pages. Blocking them can prevent sign-in from working. This policy does not claim advertising or analytics products are installed when they are not part of the application.",
        ],
      },
      {
        title: "Payments",
        paragraphs: [
          "Payments are Coming Soon. A third-party payment provider may handle transactions when checkout is introduced. Checkpoint does not currently collect full payment-card numbers through this site. We will explain the provider and relevant data-handling changes before enabling payments.",
        ],
      },
      {
        title: "Data storage & third-party providers",
        paragraphs: [
          "Supabase provides authentication, database, and file storage services. Vercel hosts the application and may process security and operational logs. Support email is handled by our email provider. Contact-form messages use the existing private feedback system and are available to the authorized owner.",
          "Providers may process data outside your country under their service arrangements and safeguards; we do not claim that all data stays in India. Information may also be disclosed where legally required or necessary to investigate abuse and protect lawful rights.",
        ],
      },
      {
        title: "Security",
        paragraphs: [
          "Authentication and database/storage access rules restrict private records and original PDFs. Covers and preview images are intended to be public; locked-preview images are obscured before publication. No system can guarantee absolute security. Report suspected issues through support.",
        ],
      },
      {
        title: "Data retention",
        paragraphs: [
          "Information is retained as reasonably needed for its purpose, account administration, support, security, disputes, or legal recordkeeping. Retention differs by record type and provider backup/log practices. Information no longer needed should be deleted or anonymized where practicable; immediate deletion from every backup is not guaranteed.",
        ],
      },
      {
        title: "Your requests & rights",
        paragraphs: [
          "Contact us to request access, correction, or deletion, withdraw consent where processing relies on it, or raise a privacy complaint. We may verify your identity using only appropriate information. We will explain any legal reason that limits a request. Withdrawal can affect services that need the information. Rights apply according to applicable law.",
        ],
      },
      {
        title: "Children's privacy",
        paragraphs: [
          "Accounts and personal-information submission are not intended for children under 18 acting independently. A parent or guardian who believes a child has supplied personal information should contact us so that we can review it. Educational material may be read with appropriate adult guidance.",
        ],
      },
      {
        title: "Policy changes & contact",
        paragraphs: [
          "We will update this policy and its date when practices change, and communicate material changes where appropriate. Send privacy requests to the support address below with enough information to identify the relevant record, without including passwords or sensitive payment details.",
        ],
      },
    ],
  },
  "refund-policy": {
    title: "Refund & Cancellation Policy",
    description:
      "How we address verified problems with digital PDF products and payments.",
    sections: [
      {
        title: "Current availability & your rights",
        paragraphs: [
          "Payments and paid downloads are Coming Soon. This policy describes future digital orders, not an active checkout. Applicable consumer rights take precedence over any restriction below.",
        ],
      },
      {
        title: "When a refund may be considered",
        paragraphs: [
          "We review verifiable payment and technical problems. Depending on the issue, we may first restore access or provide a working replacement, without limiting a refund required by law.",
        ],
        bullets: [
          "Duplicate payment or a verified payment-processing issue.",
          "Payment deducted but access not delivered due to a verified technical or payment problem.",
          "An incorrect product delivered through platform error.",
          "A corrupted or unusable PDF that Checkpoint cannot replace.",
          "Similar exceptional, verified technical problems.",
        ],
      },
      {
        title: "After successful digital access",
        paragraphs: [
          "Change of mind, no longer needing notes, choosing the wrong product yourself, preference-based dissatisfaction, and interview or employment outcomes generally do not qualify after successful access or download. This does not exclude remedies for defective, misdescribed, or undelivered material, or any entitlement under applicable law.",
        ],
      },
      {
        title: "Requesting help",
        paragraphs: [
          "Email support with your registered email, order/payment reference, product name, and issue description. Include a screenshot if useful, removing sensitive payment details and unrelated personal information. We will review the records and explain the outcome or request relevant additional information.",
        ],
      },
      {
        title: "Approved refunds",
        paragraphs: [
          "Approved refunds normally return to the original payment method through the payment provider. Processing depends on the provider and bank. We will communicate relevant status without promising a fixed banking period we cannot control.",
        ],
      },
      {
        title: "Cancellation",
        paragraphs: [
          "A successfully completed digital order normally cannot be cancelled once access is provided, subject to applicable law. Contact us promptly about an order error or failed access.",
        ],
      },
    ],
  },
  "delivery-policy": {
    title: "Digital Delivery Policy",
    description:
      "How verified digital purchases will reach My Library when payments launch.",
    sections: [
      {
        title: "Digital products only",
        paragraphs: [
          "Checkpoint provides PDF notes and digital educational resources. There is no physical shipping, courier, cash on delivery, or shipping fee. Payments and paid downloads are currently Coming Soon.",
        ],
      },
      {
        title: "Planned delivery process",
        paragraphs: [
          "When purchases are enabled, delivery will follow this sequence:",
        ],
        bullets: [
          "You complete payment through the supported checkout.",
          "The server verifies payment with the provider.",
          "A purchase entitlement is created for your account and product.",
          "The product appears in My Library.",
          "Authorized PDF access or download becomes available.",
        ],
      },
      {
        title: "Account & payment verification",
        paragraphs: [
          "Use the correct registered email and sign in to the account associated with the order. Access requires server-side verification, not just a browser success screen or screenshot. Pending, failed, or unverified payments do not automatically create access. Any alternative authorized delivery method will be clearly communicated.",
        ],
      },
      {
        title: "Technical delays",
        paragraphs: [
          "Provider incidents, connectivity, maintenance, or payment confirmation can delay access. Avoid paying again merely because confirmation is pending; check the status or contact support. We do not promise immediate access regardless of verification.",
        ],
      },
      {
        title: "Failed access support",
        paragraphs: [
          "For missing access after successful payment or an unusable file, send your registered email, order/payment reference, product, and issue description to support. We will investigate and seek to restore access or provide a working replacement. Verified unresolved issues are covered by the Refund & Cancellation Policy.",
        ],
      },
    ],
  },
  disclaimer: {
    title: "Disclaimer",
    description:
      "The educational purpose and limitations of Checkpoint resources.",
    sections: [
      {
        title: "Independent educational resources",
        paragraphs: [
          "Checkpoint provides independent interview-preparation material for education and revision. Notes, diagrams, and code examples are not official recruitment material or personalized employment advice.",
        ],
      },
      {
        title: "No employer endorsement",
        paragraphs: [
          "Checkpoint is not affiliated with or endorsed by referenced employers or companies unless explicitly stated and supported. Third-party company, product, and trademark names belong to their owners and are used for identification and educational discussion.",
        ],
      },
      {
        title: "No guaranteed outcomes",
        paragraphs: [
          "We do not guarantee questions actually asked, selection, a job offer, salary, employment, exam results, or recruitment decisions. Your experience, practical skills, preparation, and the decision-maker's requirements all matter.",
        ],
      },
      {
        title: "Changing technology & corrections",
        paragraphs: [
          "We aim for useful and understandable explanations, but errors can occur and technology and interview patterns change. Verify important current information against authoritative documentation and test code appropriately. Contact support with corrections. Nothing in this disclaimer removes remedies under applicable law.",
        ],
      },
    ],
  },
};
