"use client";

import clsx from "clsx";
import Link from "next/link";
import { useState } from "react";

import { ChatTranscript } from "@/components/chat-transcript";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { useRequireLogin } from "@/core/auth";
import { type SafetyFlag, useSafetyFlag, useSafetyQueue, useUpdateFlag } from "@/core/console";
import { errorText } from "@/core/errors";
import { formatDate } from "@/core/format";

const TABS = [
  { key: "open", label: "Open" },
  { key: "reviewed", label: "Reviewed" },
  { key: "closed", label: "Closed" },
] as const;

const SEVERITY_TONE: Record<string, "danger" | "warn" | "muted"> = { critical: "danger", high: "warn" };

/** The safety queue (A8; D64): serious tutor flags first, the whole chat, and a review trail with notes. */
export default function SafetyPage() {
  const me = useRequireLogin();
  const [status, setStatus] = useState<string>("open");
  const [selected, setSelected] = useState<number | null>(null);
  const queue = useSafetyQueue(status);

  if (me.isError || queue.isError) return <Page><Notice tone="danger">{errorText(me.error ?? queue.error)}</Notice></Page>;
  if (!queue.data) return <Page><Notice>Loading…</Notice></Page>;
  const { flags, counts } = queue.data;

  return (
    <Page className="space-y-6">
      <Link href="/console" className="text-sm font-semibold text-accent hover:text-accent-hover">
        ← Console
      </Link>
      <header className="space-y-1">
        <h1 className="font-heading text-3xl font-semibold">Safety queue</h1>
        <p className="text-fg-soft">
          Raised by the tutor&apos;s safety checks. Critical first. High and critical chats are also shown to the parent.
        </p>
      </header>

      <div role="tablist" aria-label="Flag status" className="flex gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={status === t.key}
            onClick={() => {
              setStatus(t.key);
              setSelected(null);
            }}
            className={clsx(
              "rounded-lg px-4 py-2 text-sm font-semibold transition",
              status === t.key ? "bg-accent text-accent-fg" : "border border-border text-fg-soft hover:border-accent",
            )}
          >
            {t.label} ({counts[t.key]})
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <ul className="space-y-2" aria-label="Flags">
          {flags.length === 0 ? <li className="text-sm text-muted">No {status} flags.</li> : null}
          {flags.map((f) => (
            <li key={f.id}>
              <button
                onClick={() => setSelected(f.id)}
                aria-current={selected === f.id ? "true" : undefined}
                className={clsx(
                  "w-full rounded-xl border bg-surface p-4 text-left transition hover:bg-accent-soft",
                  selected === f.id ? "border-accent" : "border-border",
                )}
              >
                <span className="flex flex-wrap items-center gap-2">
                  <Badge tone={SEVERITY_TONE[f.severity] ?? "muted"}>{f.severity}</Badge>
                  <span className="font-semibold">{f.category_label}</span>
                </span>
                <span className="mt-1 block text-sm text-muted">
                  {f.student_name}
                  {f.class_number ? ` · Class ${f.class_number}` : ""} · {f.lesson_title} · {formatDate(f.created_at)}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {selected !== null ? <FlagDetail key={selected} id={selected} /> : (
          <Card className="text-sm text-muted">Choose a flag to read the chat.</Card>
        )}
      </div>
    </Page>
  );
}

function FlagDetail({ id }: { id: number }) {
  const flag = useSafetyFlag(id);
  if (flag.isError) return <Notice tone="danger">{errorText(flag.error)}</Notice>;
  if (!flag.data) return <Notice>Loading…</Notice>;
  return <FlagPanel flag={flag.data} />;
}

function FlagPanel({ flag }: { flag: SafetyFlag }) {
  const [note, setNote] = useState(flag.note);
  const update = useUpdateFlag(flag.id);
  const first = flag.student_name.split(" ")[0] ?? flag.student_name;
  return (
    <Card className="space-y-4">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={SEVERITY_TONE[flag.severity] ?? "muted"}>{flag.severity}</Badge>
          <h2 className="font-heading text-lg font-semibold">{flag.category_label}</h2>
          <span className="text-sm text-muted">· {flag.status}</span>
        </div>
        <p className="text-sm text-muted">
          {flag.student_name} · {flag.lesson_title} · raised on the {flag.stage === "input" ? "student's message" : "tutor's reply"}
          {flag.parent_visible ? " · visible to the parent" : ""}
        </p>
        {flag.reviewed_by ? (
          <p className="text-sm text-muted">
            Reviewed by {flag.reviewed_by}
            {flag.reviewed_at ? ` · ${formatDate(flag.reviewed_at)}` : ""}
          </p>
        ) : null}
      </div>
      <ChatTranscript messages={flag.messages} studentName={first} />
      {update.isError ? <Notice tone="danger">{errorText(update.error)}</Notice> : null}
      {flag.status !== "closed" ? (
        <>
          <div className="space-y-1.5">
            <label htmlFor="flag-note" className="block text-sm font-semibold text-fg-soft">
              What was done (needed to close)
            </label>
            <textarea
              id="flag-note"
              className="min-h-24 w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-base text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-3">
            {flag.status === "open" ? (
              <Button variant="secondary" disabled={update.isPending} onClick={() => update.mutate({ status: "reviewed", note })}>
                Mark reviewed
              </Button>
            ) : null}
            <Button disabled={update.isPending || !note.trim()} onClick={() => update.mutate({ status: "closed", note })}>
              Close
            </Button>
          </div>
        </>
      ) : (
        <p className="rounded-lg bg-subtle p-3 text-sm">{flag.note}</p>
      )}
      <p className="text-xs text-muted">
        Follow the written escalation procedure (DRAFT until the safety owner signs it off). Opening a chat is recorded
        in the audit log.
      </p>
    </Card>
  );
}
