"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { useLogout, useMe } from "@/core/auth";

export function SiteHeader() {
  const me = useMe();
  const logout = useLogout();
  const router = useRouter();
  return (
    <header className="border-b border-border bg-surface/80 backdrop-blur">
      <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
        <Link href={me.data ? "/home" : "/"} className="font-mono text-lg font-semibold">
          <span className="text-accent">&gt;</span> tutor
        </Link>
        {me.data ? (
          <div className="flex items-center gap-3">
            <span className="hidden font-mono text-sm text-muted sm:inline">{me.data.full_name}</span>
            <Button
              variant="ghost"
              onClick={() => logout.mutate(undefined, { onSettled: () => router.push("/login") })}
              disabled={logout.isPending}
            >
              log out
            </Button>
          </div>
        ) : null}
      </div>
    </header>
  );
}
