"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/utils/supabase/client";
import {
  accountNavigation,
  type AccountNavigation,
} from "@/lib/account-navigation";

type State = { signedIn: boolean; navigation: AccountNavigation } | null;
const AccountContext = createContext<State>(null);
export const useAccountNavigation = () => useContext(AccountContext);

export function AccountNavigationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [state, setState] = useState<State>(null);
  const pathname = usePathname();
  useEffect(() => {
    const client = createClient();
    let active = true;
    let revision = 0;
    const refresh = async () => {
      const current = ++revision;
      const publish = (value: State) => {
        if (active && current === revision) setState(value);
      };
      try {
        const { data, error } = await client.auth.getUser();
        if (error || !data.user) {
          publish({ signedIn: false, navigation: accountNavigation(false) });
          return;
        }
        const { data: profile, error: roleError } = await client
          .from("profiles")
          .select("role")
          .eq("id", data.user.id)
          .maybeSingle();
        if (roleError) throw new Error("Navigation unavailable");
        if (profile?.role === "admin") {
          publish({
            signedIn: true,
            navigation: accountNavigation(true, "admin"),
          });
          return;
        }
        const { data: creator, error: statusError } = await client
          .from("creator_profiles")
          .select("status")
          .eq("user_id", data.user.id)
          .maybeSingle();
        if (statusError) throw new Error("Navigation unavailable");
        publish({
          signedIn: true,
          navigation: accountNavigation(true, profile?.role, creator?.status),
        });
      } catch {
        // Do not guess a workspace or show an application CTA after a failed lookup.
        publish(null);
      }
    };
    void refresh();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const { data } = client.auth.onAuthStateChange(() => {
      ++revision;
      setState(null);
      clearTimeout(timer);
      // Auth callbacks must return before starting another Supabase auth request.
      timer = setTimeout(() => {
        if (active) void refresh();
      }, 0);
    });
    const onFocus = () => {
      void refresh();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener("focus", onFocus);
      data.subscription.unsubscribe();
    };
  }, [pathname]);
  return (
    <AccountContext.Provider value={state}>{children}</AccountContext.Provider>
  );
}

export function AccountWorkspaceLink({
  className,
  close,
  publicCta = false,
}: {
  className?: string;
  close?: () => void;
  publicCta?: boolean;
}) {
  const state = useAccountNavigation();
  if (!state || (!state.signedIn && !publicCta)) return null;
  return (
    <Link href={state.navigation.href} className={className} onClick={close}>
      {state.navigation.label}
    </Link>
  );
}
