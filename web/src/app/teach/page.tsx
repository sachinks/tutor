"use client";

import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { useRequireLogin } from "@/core/auth";
import { sessionTime, useTeachBatches } from "@/core/batches";
import { errorText } from "@/core/errors";

/** A batch teacher's home (T3/T6, D67): their batches and the next class in each. */
export default function TeachPage() {
  const me = useRequireLogin();
  const batches = useTeachBatches();
  if (me.isError || batches.isError) return <Page><Notice tone="danger">{errorText(me.error ?? batches.error)}</Notice></Page>;
  if (!batches.data) return <Page><Notice>Loading…</Notice></Page>;
  return (
    <Page className="space-y-6">
      <header className="space-y-1">
        <p className="text-sm font-semibold tracking-wider text-accent uppercase">Teach</p>
        <h1 className="font-heading text-3xl font-semibold">Hello, {me.data?.full_name.split(" ")[0]}</h1>
      </header>
      {batches.data.length === 0 ? <Notice>No batches yet. Operations assign you one.</Notice> : null}
      <div className="grid gap-4 md:grid-cols-2">
        {batches.data.map((b) => (
          <Link key={b.id} href={`/teach/batches/${b.id}`} className="block">
            <Card className="h-full space-y-3 transition hover:border-accent">
              <div className="flex flex-wrap gap-2">
                <Badge tone="accent">{b.mode === "online" ? "Online" : b.centre}</Badge>
                <Badge>{b.students} students</Badge>
              </div>
              <h2 className="font-heading text-lg font-semibold">{b.title}</h2>
              <p className="text-sm text-fg-soft">
                {b.schedule} · {b.held} classes held
              </p>
              {b.next_session ? (
                <p className="text-sm">
                  <span className="text-muted">Next: </span>
                  <span className="font-semibold">{sessionTime(b.next_session.starts_at)}</span>
                  {b.next_session.topic ? ` · ${b.next_session.topic}` : ""}
                </p>
              ) : null}
            </Card>
          </Link>
        ))}
      </div>
    </Page>
  );
}
