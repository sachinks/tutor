"use client";

import clsx from "clsx";
import Link from "next/link";
import { useState } from "react";

import { RichText } from "@/components/rich-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { type Application, type Grant, ROLE_LABEL, useApplications, useDecide } from "@/core/applications";
import { useRequireLogin } from "@/core/auth";
import { errorText } from "@/core/errors";
import { formatDay } from "@/core/format";

const TABS = [
  { key: "submitted", label: "To review" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Declined" },
] as const;

/** Teacher applications (A6, D68): read the application and sample, grant scoped roles or decline with a note. */
export default function ApplicationsPage() {
  const me = useRequireLogin();
  const [status, setStatus] = useState<string>("submitted");
  const [selected, setSelected] = useState<number | null>(null);
  const list = useApplications(status);

  if (me.isError || list.isError) return <Page><Notice tone="danger">{errorText(me.error ?? list.error)}</Notice></Page>;
  if (!list.data) return <Page><Notice>Loading…</Notice></Page>;
  const current = list.data.applications.find((a) => a.id === selected) ?? null;

  return (
    <Page className="space-y-6">
      <Link href="/console" className="text-sm font-semibold text-accent hover:text-accent-hover">
        ← Console
      </Link>
      <h1 className="font-heading text-3xl font-semibold">Teacher applications</h1>
      <div role="tablist" aria-label="Application status" className="flex gap-2">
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
              "rounded-lg px-4 py-2 text-sm font-semibold",
              status === t.key ? "bg-accent text-accent-fg" : "border border-border text-fg-soft hover:border-accent",
            )}
          >
            {t.label} ({list.data.counts[t.key] ?? 0})
          </button>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <ul className="space-y-2" aria-label="Applications">
          {list.data.applications.length === 0 ? <li className="text-sm text-muted">None.</li> : null}
          {list.data.applications.map((a) => (
            <li key={a.id}>
              <button
                onClick={() => setSelected(a.id)}
                aria-current={selected === a.id ? "true" : undefined}
                className={clsx(
                  "w-full rounded-xl border bg-surface p-4 text-left hover:bg-accent-soft",
                  selected === a.id ? "border-accent" : "border-border",
                )}
              >
                <span className="block font-semibold">{a.full_name}</span>
                <span className="text-sm text-muted">
                  {a.subject_names.join(", ")} · Classes {a.class_numbers.join(", ")} · {a.city} · {formatDay(a.created_at)}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {current ? <Review key={current.id} a={current} /> : <Card className="text-sm text-muted">Choose an application.</Card>}
      </div>
    </Page>
  );
}

function Review({ a }: { a: Application }) {
  const options: Grant[] = [];
  for (const role of [...a.roles, "reviewer"])
    for (const subject of a.subjects)
      for (const c of a.class_numbers) options.push({ role: role as Grant["role"], subject, class_number: c });
  const key = (g: Grant) => `${g.role}:${g.subject}:${g.class_number}`;
  const [chosen, setChosen] = useState<Set<string>>(
    () => new Set(options.filter((g) => g.role !== "reviewer").map(key)),
  );
  const [note, setNote] = useState("");
  const decide = useDecide(a.id);
  const names = Object.fromEntries(a.subjects.map((s, i) => [s, a.subject_names[i] ?? s]));

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-heading text-xl font-semibold">{a.full_name}</h2>
        <Badge>{a.mode === "both" ? "Online and centre" : a.mode === "centre" ? "Centre" : "Online"}</Badge>
      </div>
      <p className="text-sm text-muted">
        {a.contact} · {a.city} · applied {formatDay(a.created_at)}
      </p>
      <dl className="space-y-3 text-sm">
        <div>
          <dt className="font-semibold text-fg-soft">Qualifications</dt>
          <dd>{a.qualifications}</dd>
        </div>
        <div>
          <dt className="font-semibold text-fg-soft">Experience</dt>
          <dd>{a.experience}</dd>
        </div>
        <div>
          <dt className="font-semibold text-fg-soft">Sample explanation</dt>
          <dd className="space-y-2 rounded-lg bg-subtle p-3">
            <RichText text={a.sample} />
          </dd>
        </div>
      </dl>
      {a.status === "submitted" ? (
        <>
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-fg-soft">Grant</legend>
            <div className="grid gap-1 sm:grid-cols-2">
              {options.map((g) => (
                <label key={key(g)} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={chosen.has(key(g))}
                    onChange={() =>
                      setChosen((s) => {
                        const n = new Set(s);
                        if (n.has(key(g))) n.delete(key(g));
                        else n.add(key(g));
                        return n;
                      })
                    }
                  />
                  {ROLE_LABEL[g.role]} · {names[g.subject]} {g.class_number}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="space-y-1.5">
            <label htmlFor="app-note" className="block text-sm font-semibold text-fg-soft">
              Note to the applicant (needed to decline)
            </label>
            <textarea
              id="app-note"
              className="min-h-20 w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-base"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          {decide.isError ? <Notice tone="danger">{errorText(decide.error)}</Notice> : null}
          <div className="flex flex-wrap gap-3">
            <Button
              disabled={!chosen.size || decide.isPending}
              onClick={() =>
                decide.mutate({ decision: "approve", note, grants: options.filter((g) => chosen.has(key(g))) })
              }
            >
              Approve and grant {chosen.size}
            </Button>
            <Button
              variant="secondary"
              disabled={!note.trim() || decide.isPending}
              onClick={() => decide.mutate({ decision: "reject", note, grants: [] })}
            >
              Decline
            </Button>
          </div>
        </>
      ) : (
        <p className="text-sm">
          {a.status === "approved"
            ? `Granted: ${a.granted.map((g) => `${ROLE_LABEL[g.role]} · ${names[g.subject] ?? g.subject} ${g.class_number ?? ""}`).join("; ")}`
            : `Declined: ${a.note}`}
          {a.decided_by ? ` — ${a.decided_by}` : ""}
        </p>
      )}
    </Card>
  );
}
