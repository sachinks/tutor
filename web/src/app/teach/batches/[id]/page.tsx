"use client";

import clsx from "clsx";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { useRequireLogin } from "@/core/auth";
import { sessionTime, useMarkAttendance, useSessionAttendance, useTeachBatch } from "@/core/batches";
import { errorText } from "@/core/errors";

type Mark = "present" | "late" | "absent";
const MARKS: { key: Mark; label: string }[] = [
  { key: "present", label: "Present" },
  { key: "late", label: "Late" },
  { key: "absent", label: "Absent" },
];

/** One batch for its teacher (T6, D67): roster (names and classes only), sessions with attendance, class skills. */
export default function TeachBatchPage() {
  const { id } = useParams<{ id: string }>();
  const me = useRequireLogin();
  const batch = useTeachBatch(id);
  const [selected, setSelected] = useState<string | null>(null);
  const [now] = useState(() => Date.now()); // when the page opened: past vs coming-up classes

  if (me.isError || batch.isError) return <Page><Notice tone="danger">{errorText(me.error ?? batch.error)}</Notice></Page>;
  if (!batch.data) return <Page><Notice>Loading…</Notice></Page>;
  const b = batch.data;
  const past = b.sessions.filter((s) => new Date(s.starts_at).getTime() <= now + 15 * 60_000);
  const upcoming = b.sessions.filter((s) => new Date(s.starts_at).getTime() > now + 15 * 60_000).slice(0, 4);
  const current = selected ?? past[past.length - 1]?.id ?? null;

  return (
    <Page className="space-y-6">
      <Link href="/teach" className="text-sm font-semibold text-accent hover:text-accent-hover">
        ← Teach
      </Link>
      <header className="space-y-1">
        <h1 className="font-heading text-3xl font-semibold">{b.title}</h1>
        <p className="text-fg-soft">
          {b.schedule} · {b.roster.length} students · {b.held} classes held
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-6">
          <section aria-label="Attendance" className="space-y-3">
            <h2 className="font-heading text-xl font-semibold">Attendance</h2>
            <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Classes">
              {past.slice(-8).reverse().map((s) => (
                <button
                  key={s.id}
                  role="tab"
                  aria-selected={current === s.id}
                  onClick={() => setSelected(s.id)}
                  className={clsx(
                    "shrink-0 rounded-lg border px-3 py-2 text-left text-sm",
                    current === s.id ? "border-accent bg-accent-soft" : "border-border",
                  )}
                >
                  <span className="block font-semibold">{sessionTime(s.starts_at)}</span>
                  <span className="text-xs text-muted">
                    {s.marked ? `${s.came} of ${b.roster.length} came` : "Not marked"}
                  </span>
                </button>
              ))}
            </div>
            {current ? <MarkPanel key={current} sessionId={current} /> : <Notice>No classes held yet.</Notice>}
          </section>

          <section aria-label="Coming up" className="space-y-3">
            <h2 className="font-heading text-xl font-semibold">Coming up</h2>
            <Card className="divide-y divide-border p-0">
              {upcoming.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <span>
                    <span className="block font-semibold">{sessionTime(s.starts_at)}</span>
                    <span className="text-sm text-muted">{s.topic ?? "Topic to be set"}</span>
                  </span>
                  {s.meeting_url ? (
                    <a href={s.meeting_url} target="_blank" rel="noreferrer" className={buttonClass("secondary")}>
                      Class link
                    </a>
                  ) : s.room ? (
                    <Badge>{s.room}</Badge>
                  ) : null}
                </div>
              ))}
            </Card>
          </section>
        </div>

        <aside className="space-y-6">
          <section aria-label="Students" className="space-y-3">
            <h2 className="font-heading text-xl font-semibold">Students</h2>
            <Card className="p-0">
              <ul className="divide-y divide-border">
                {b.roster.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <span>
                      {s.full_name}
                      {s.class_number ? <span className="text-sm text-muted"> · Class {s.class_number}</span> : null}
                    </span>
                    <span className="text-sm text-muted">
                      {s.attended}/{b.held}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
            <p className="text-xs text-muted">You see names and classes only. Contact details stay with operations.</p>
          </section>

          <section aria-label="Class skills" className="space-y-3">
            <h2 className="font-heading text-xl font-semibold">What the class finds hard</h2>
            <Card className="space-y-2">
              {b.skills.map((s) => (
                <div key={s.code} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0">{s.name}</span>
                  <span className="shrink-0 tabular-nums">
                    {s.weak ? <Badge tone="warn">{s.weak} need help</Badge> : null}{" "}
                    <span className="text-muted">{s.mastered} mastered</span>
                  </span>
                </div>
              ))}
              <p className="pt-1 text-xs text-muted">From students&apos; quizzes in the course, most needed first.</p>
            </Card>
          </section>
        </aside>
      </div>
    </Page>
  );
}

function MarkPanel({ sessionId }: { sessionId: string }) {
  const data = useSessionAttendance(sessionId);
  const mark = useMarkAttendance(sessionId);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  if (data.isError) return <Notice tone="danger">{errorText(data.error)}</Notice>;
  if (!data.data) return <Notice>Loading…</Notice>;
  const { students, can_mark: canMark, session } = data.data;
  const value = (id: string, saved?: string | null) => marks[id] ?? (saved as Mark | undefined);
  const all = students.every((s) => value(s.id, s.status));

  return (
    <Card className="space-y-4">
      <p className="text-sm text-muted">
        {sessionTime(session.starts_at)}
        {session.topic ? ` · ${session.topic}` : ""}
      </p>
      <ul className="space-y-2">
        {students.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-2">
            <span>{s.full_name}</span>
            <span className="flex gap-1" role="radiogroup" aria-label={`${s.full_name} attendance`}>
              {MARKS.map((m) => (
                <button
                  key={m.key}
                  role="radio"
                  aria-checked={value(s.id, s.status) === m.key}
                  disabled={!canMark}
                  onClick={() => setMarks((x) => ({ ...x, [s.id]: m.key }))}
                  className={clsx(
                    "rounded-md border px-2.5 py-1 text-sm",
                    value(s.id, s.status) === m.key ? "border-accent bg-accent text-accent-fg" : "border-border",
                  )}
                >
                  {m.label}
                </button>
              ))}
            </span>
          </li>
        ))}
      </ul>
      {mark.isError ? <Notice tone="danger">{errorText(mark.error)}</Notice> : null}
      {canMark ? (
        <div className="flex items-center gap-3">
          <Button
            disabled={!all || mark.isPending || Object.keys(marks).length === 0}
            onClick={() =>
              mark.mutate(
                students.map((s) => ({ student_id: s.id, status: value(s.id, s.status) ?? "absent" })),
                { onSuccess: () => setMarks({}) },
              )
            }
          >
            {mark.isPending ? "Saving…" : "Save attendance"}
          </Button>
          {mark.isSuccess && Object.keys(marks).length === 0 ? <span className="text-sm text-muted">Saved</span> : null}
        </div>
      ) : (
        <p className="text-sm text-muted">Attendance opens when the class starts.</p>
      )}
    </Card>
  );
}
