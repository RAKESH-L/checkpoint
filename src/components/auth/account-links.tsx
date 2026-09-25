"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useFormStatus } from "react-dom";
import { createClient } from "@/utils/supabase/client";
import { signOut } from "@/app/login/actions";
function SignOutButton() {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className="btn-secondary">
      {pending ? "Signing out..." : "Sign out"}
    </button>
  );
}
export function AccountLinks({ close }: { close?: () => void }) {
  const [signedIn, setSignedIn] = useState(false);
  const pathname = usePathname();
  useEffect(() => {
    const client = createClient();
    let active = true;
    void client.auth
      .getUser()
      .then(({ data }) => {
        if (active) setSignedIn(!!data.user);
      })
      .catch(() => {
        if (active) setSignedIn(false);
      });
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      if (active) setSignedIn(!!session);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [pathname]);
  return (
    <>
      <Link
        onClick={close}
        href="/library"
        className="rounded-xl px-4 py-3 text-sm font-medium text-slate-600 hover:text-indigo-700"
      >
        My Library
      </Link>
      {signedIn ? (
        <form action={signOut}>
          <SignOutButton />
        </form>
      ) : (
        <Link onClick={close} href="/login" className="btn-primary">
          Sign in
        </Link>
      )}
    </>
  );
}
