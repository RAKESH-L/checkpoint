export type CreatorStatus = "pending" | "approved" | "rejected" | "suspended";
export type AccountNavigation = {
  label: string;
  href: "/admin" | "/creator" | "/become-a-creator";
  accountType: "visitor" | "user" | "admin" | CreatorStatus | "unavailable";
};

// Presentation only: route guards and database authorization remain authoritative.
// Pure and safe to use on either server or client; accepts no private profile data.
export function accountNavigation(
  signedIn: boolean,
  role?: string | null,
  status?: string | null,
): AccountNavigation {
  if (!signedIn)
    return {
      label: "Become a creator",
      href: "/become-a-creator",
      accountType: "visitor",
    };
  if (role === "admin")
    return { label: "Admin workspace", href: "/admin", accountType: "admin" };
  if (role === "creator" && status === "approved")
    return {
      label: "Creator workspace",
      href: "/creator",
      accountType: "approved",
    };
  if (status)
    return {
      label: "Creator application",
      href: "/become-a-creator",
      accountType:
        status === "pending" || status === "rejected" || status === "suspended"
          ? status
          : "unavailable",
    };
  return {
    label: "Become a creator",
    href: "/become-a-creator",
    accountType: "user",
  };
}
