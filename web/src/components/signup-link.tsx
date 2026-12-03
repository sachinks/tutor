"use client";

import Link from "next/link";

import { useSite } from "@/core/site";

/** "Create a student account", only where sign-up is open (closed on the hosted demo, D55). */
export function SignupLink({ className }: { className?: string }) {
  const site = useSite();
  if (!site.data?.signup_open) return null;
  return (
    <Link href="/signup" className={className}>
      Create a student account
    </Link>
  );
}
