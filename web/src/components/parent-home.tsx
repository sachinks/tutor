"use client";

import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { type Child, CHILD_STATUS, useChildrenProgress } from "@/core/parent";
import { useSite } from "@/core/site";
import { plural } from "@/core/format";

/** A parent's home (D53): each child at a glance; the card opens the child's progress page. */
export function ParentHome({ items }: { items: Child[] }) {
  const progress = useChildrenProgress(items);
  const canAdd = useSite().data?.signup_open === true; // closed on the hosted demo (D55)

  if (items.length === 0) {
    return (
      <Card className="space-y-4">
        <p className="text-fg-soft">
          No children linked yet. Add your child&apos;s account here, or ask them to sign up with your mobile or email:
          we&apos;ll send you a link to approve it.
        </p>
        {canAdd ? (
          <Link href="/children/new" className={buttonClass("primary")}>
            Add a child
          </Link>
        ) : null}
      </Card>
    );
  }

  return (
    <section aria-label="Your children" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-heading text-xl font-semibold">Your children</h2>
        <Link href="/payments" className="ml-auto text-sm font-semibold text-accent hover:text-accent-hover">
          Payments
        </Link>
        {canAdd ? (
          <Link href="/children/new" className="text-sm font-semibold text-accent hover:text-accent-hover">
            Add a child
          </Link>
        ) : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {items.map((child, i) => {
          const status = CHILD_STATUS[child.status] ?? { label: child.status, tone: "muted" as const };
          const data = progress[i]?.data;
          return (
            <Link
              key={child.id}
              href={`/children/${child.id}`}
              className="block space-y-3 rounded-xl border border-border bg-surface p-5 transition hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-heading text-lg font-semibold">{child.full_name}</h3>
                <Badge tone={status.tone}>{status.label}</Badge>
              </div>
              <p className="text-sm text-muted">Class {child.class_number}</p>
              {data ? (
                <p className="text-sm text-fg-soft">
                  {plural(data.lessons_finished, "chapter")} finished · {plural(data.courses.length, "course")} ·{" "}
                  {data.streak_days ? `${plural(data.streak_days, "day")} in a row` : "no streak yet"}
                </p>
              ) : progress[i]?.isError ? (
                <p className="text-sm text-muted">Progress isn&apos;t available right now.</p>
              ) : (
                <p className="text-sm text-muted">Loading progress…</p>
              )}
              <p className="text-sm font-semibold text-accent">See progress →</p>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
