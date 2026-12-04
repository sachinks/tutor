"use client";

import Link from "next/link";
import { useState } from "react";

import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { sessionTime, useMySessions } from "@/core/batches";

const SOON_MS = 15 * 60_000;

/** The student's next live class on home (S8, D67). Nothing when they aren't in a batch. */
export function NextClass() {
  const sessions = useMySessions();
  const [now] = useState(() => Date.now());
  const next = sessions.data?.[0];
  if (!next) return null;
  const startsIn = new Date(next.starts_at).getTime() - now;
  const open = startsIn <= SOON_MS;
  return (
    <Card className="flex flex-wrap items-center justify-between gap-4 border-accent">
      <div className="min-w-0 space-y-1">
        <p className="text-sm font-semibold tracking-wider text-accent uppercase">Next live class</p>
        <p className="font-heading text-lg font-semibold">{sessionTime(next.starts_at)}</p>
        <p className="text-sm text-fg-soft">
          <Link href={`/batches/${next.batch_slug}`} className="hover:text-accent">
            {next.batch_title}
          </Link>
          {next.topic ? ` · ${next.topic}` : ""}
          {next.room ? ` · ${next.centre}, ${next.room}` : ""}
        </p>
      </div>
      {next.meeting_url ? (
        <a
          href={next.meeting_url}
          target="_blank"
          rel="noreferrer"
          className={buttonClass(open ? "primary" : "secondary")}
        >
          {open ? "Join now" : "Class link"}
        </a>
      ) : null}
    </Card>
  );
}
