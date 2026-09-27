"use client";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import {
  AccountWorkspaceLink,
  useAccountNavigation,
} from "./account-navigation-provider";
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
  const account = useAccountNavigation();
  return (
    <>
      <Link
        onClick={close}
        href="/library"
        className="rounded-xl px-4 py-3 text-sm font-medium text-slate-600 hover:text-indigo-700"
      >
        My Library
      </Link>
      {account?.signedIn ? (
        <>
          <AccountWorkspaceLink
            close={close}
            className="text-sm font-medium text-indigo-700"
          />
          <form action={signOut}>
            <SignOutButton />
          </form>
        </>
      ) : (
        <Link onClick={close} href="/login" className="btn-primary">
          Sign in
        </Link>
      )}
    </>
  );
}
