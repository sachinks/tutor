"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

import { UnlockCard } from "@/components/unlock-card";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { useMe } from "@/core/auth";
import { sessionTime, useBatch } from "@/core/batches";
import { errorText } from "@/core/errors";
import { formatRupees } from "@/core/format";

/** One live batch (D67): who teaches, when it meets, and for an enrolled student the next classes with the link. */
export default function BatchPage() {
  const { slug } = useParams<{ slug: string }>();
  const batch = useBatch(slug);
  const me = useMe();

  if (batch.isError) return <Page><Notice tone="danger">{errorText(batch.error)}</Notice></Page>;
  if (!batch.data) return <Page><Notice>Loading…</Notice></Page>;
  const b = batch.data;
  const student = me.data?.student?.status === "active";
  const a = b.my_attendance;

  return (
    <Page className="space-y-6">
      <Link href="/batches" className="text-sm font-semibold text-accent hover:text-accent-hover">
        ← Live classes
      </Link>
      <header className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Badge tone="accent">{b.mode === "online" ? "Live online" : `At ${b.centre}`}</Badge>
          {b.enrolled ? <Badge tone="success">You&apos;re in this batch</Badge> : null}
        </div>
        <h1 className="font-heading text-3xl font-semibold">{b.title}</h1>
        <p className="text-fg-soft">{b.summary}</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-6">
          <Card className="space-y-3">
            <h2 className="font-heading text-lg font-semibold">{b.enrolled ? "Your next classes" : "Coming up"}</h2>
            {b.upcoming.length ? (
              <ul className="divide-y divide-border">
                {b.upcoming.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <span>
                      <span className="block font-semibold">{sessionTime(s.starts_at)}</span>
                      <span className="text-sm text-muted">
                        {s.topic ?? "Topic to be announced"}
                        {s.room ? ` · ${s.room}` : ""}
                      </span>
                    </span>
                    {s.meeting_url ? (
                      <a href={s.meeting_url} target="_blank" rel="noreferrer" className={buttonClass("secondary")}>
                        Join class
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">No classes scheduled yet.</p>
            )}
            {!b.enrolled && b.mode === "online" ? (
              <p className="text-xs text-muted">The class link shows here once you&apos;re in the batch.</p>
            ) : null}
          </Card>
          {a ? (
            <Card className="space-y-2">
              <h2 className="font-heading text-lg font-semibold">Your attendance</h2>
              <p className="text-fg-soft">
                {a.present + a.late} of {a.held} classes{a.late ? ` (${a.late} late)` : ""}
              </p>
            </Card>
          ) : null}
        </div>

        <aside className="space-y-4">
          <Card className="space-y-3">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">When</dt>
                <dd className="text-right">{b.schedule}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Runs</dt>
                <dd className="text-right">
                  {new Date(b.starts_on).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} –{" "}
                  {new Date(b.ends_on).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                </dd>
              </div>
              {b.address ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Where</dt>
                  <dd className="text-right">{b.address}</dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Seats</dt>
                <dd className="text-right">{b.seats_left ? `${b.seats_left} of ${b.seats} left` : "Full"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Course included</dt>
                <dd className="text-right">
                  <Link href={`/courses/${b.course_slug}`} className="text-accent hover:text-accent-hover">
                    {b.course_title}
                  </Link>
                </dd>
              </div>
            </dl>
          </Card>
          <Card className="space-y-1">
            <p className="text-sm text-muted">Your teacher</p>
            <p className="font-semibold">{b.teacher.name}</p>
            {b.teacher.bio ? <p className="text-sm text-fg-soft">{b.teacher.bio}</p> : null}
          </Card>
          {b.enrolled ? null : student && b.seats_left > 0 ? (
            <UnlockCard
              courseId={b.id}
              title={b.title}
              pricePaise={b.price_paise}
              includesTutor
              productType="batch"
              what={`${b.sessions_total} live classes with ${b.teacher.name}, plus the whole ${b.course_title} course while the batch runs,`}
            />
          ) : !me.data ? (
            <Card className="space-y-2">
              <p className="font-semibold">{formatRupees(b.price_paise)} for the whole batch</p>
              <p className="text-sm text-fg-soft">Log in as a student to ask a parent to join.</p>
            </Card>
          ) : null}
        </aside>
      </div>
    </Page>
  );
}
