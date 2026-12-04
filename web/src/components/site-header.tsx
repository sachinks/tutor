"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { useLogout, useMe } from "@/core/auth";
import { CONSOLE_ROLES } from "@/core/console";
import { STUDIO_ROLES } from "@/core/studio";

export function SiteHeader() {
  const me = useMe();
  const logout = useLogout();
  const router = useRouter();
  const first = me.data?.full_name.split(" ")[0] ?? "";
  const studio = (me.data?.roles ?? []).some((r) => STUDIO_ROLES.has(r.role));
  const console_ = (me.data?.roles ?? []).some((r) => CONSOLE_ROLES.has(r.role));
  const teach = (me.data?.roles ?? []).some((r) => r.role === "batch_teacher");
  return (
    <header className="border-b border-border bg-surface print:hidden">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href={me.data ? "/home" : "/"} className="font-heading text-xl font-semibold text-fg">
          tutor
        </Link>
        <nav aria-label="Main" className="flex items-center gap-4 sm:gap-5">
          <Link href="/courses" className="text-[15px] font-semibold text-fg-soft hover:text-accent">
            Courses
          </Link>
          <Link href="/path" className="hidden text-[15px] font-semibold text-fg-soft hover:text-accent sm:inline">
            Path
          </Link>
          <Link href="/batches" className="hidden text-[15px] font-semibold text-fg-soft hover:text-accent md:inline">
            Live classes
          </Link>
          {teach ? (
            <Link href="/teach" className="text-[15px] font-semibold text-fg-soft hover:text-accent">
              Teach
            </Link>
          ) : null}
          {console_ ? (
            <Link href="/console" className="text-[15px] font-semibold text-fg-soft hover:text-accent">
              Console
            </Link>
          ) : null}
          {studio ? (
            <Link href="/studio" className="text-[15px] font-semibold text-fg-soft hover:text-accent">
              Studio
            </Link>
          ) : null}
        {me.data ? (
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="grid size-9 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent-hover"
            >
              {first.slice(0, 1).toUpperCase()}
            </span>
            <span className="hidden text-sm text-fg-soft sm:inline">{me.data.full_name}</span>
            <Button
              variant="ghost"
              className="px-3"
              onClick={() => logout.mutate(undefined, { onSettled: () => router.push("/login") })}
              disabled={logout.isPending}
            >
              Log out
            </Button>
          </div>
        ) : (
          <Link href="/login" className="text-[15px] font-semibold text-accent hover:text-accent-hover">
            Log in
          </Link>
        )}
        </nav>
      </div>
    </header>
  );
}
