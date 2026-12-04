"use client";

import clsx from "clsx";
import Link from "next/link";

import { type ParentAlert, useParentAlerts } from "@/core/parent";

const TONE: Record<string, string> = {
  danger: "border-danger bg-danger-soft",
  warn: "border-warn bg-warn-soft",
  accent: "border-accent bg-accent-soft",
  muted: "border-border bg-surface",
};

function AlertCard({ alert }: { alert: ParentAlert }) {
  const body = (
    <>
      <p className="font-semibold">{alert.title}</p>
      <p className="text-sm text-fg-soft">{alert.body}</p>
      {alert.href ? <p className="mt-1 text-sm font-semibold text-accent">Open →</p> : null}
    </>
  );
  const cls = clsx("block rounded-xl border p-4", TONE[alert.tone] ?? TONE.muted);
  return alert.href ? (
    <Link href={alert.href} className={clsx(cls, "transition hover:opacity-90")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** The parent's "needs you now" list (P3, D65). Shows nothing when all is well. */
export function ParentAlerts({ childId }: { childId?: string }) {
  const alerts = useParentAlerts();
  const items = (alerts.data ?? []).filter((a) => !childId || a.child_id === childId);
  if (!items.length) return null;
  return (
    <section aria-label="Needs your attention" className="space-y-3">
      {childId ? null : <h2 className="font-heading text-xl font-semibold">Needs your attention</h2>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {items.map((a) => (
          <li key={`${a.kind}-${a.child_id}`}>
            <AlertCard alert={childId && a.href?.startsWith(`/children/${childId}`) ? { ...a, href: a.href.replace(`/children/${childId}`, "") || null } : a} />
          </li>
        ))}
      </ul>
    </section>
  );
}
