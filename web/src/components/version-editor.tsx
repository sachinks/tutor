"use client";

import { useState } from "react";

import { plainMaths, RichText } from "@/components/rich-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { errorText } from "@/core/errors";
import { formatDay } from "@/core/format";
import {
  STATUS_LABEL,
  type Section,
  type Version,
  useAssist,
  usePublishVersion,
  useReviewVersion,
  useSaveVersion,
  useSubmitVersion,
} from "@/core/studio";

const inputClass =
  "w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-base text-fg outline-none transition focus:border-accent focus:ring-2 focus:ring-accent-soft";

/** One lesson version in the studio (T3–T5, D62): edit with AI help, review with a checklist, publish. */
export function VersionEditor({ version }: { version: Version }) {
  const [sections, setSections] = useState<Section[]>(version.sections.length ? version.sections : [{ heading: "", text: "" }]);
  const [aiUsed, setAiUsed] = useState(false);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [assistingAt, setAssistingAt] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const [showLive, setShowLive] = useState(false);

  const save = useSaveVersion(version.id);
  const submit = useSubmitVersion(version.id);
  const publish = usePublishVersion(version.id);
  const assist = useAssist(version.id);
  const editable = version.allowed.edit;
  const error = save.error ?? submit.error ?? publish.error ?? assist.error;

  const change = (i: number, patch: Partial<Section>) => {
    setSections((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    setDirty(true);
  };

  const draft = (i: number) => {
    setAssistingAt(i);
    assist.mutate(
      { heading: sections[i]?.heading ?? "", notes: notes[i] ?? "" },
      {
        onSuccess: (out) => {
          change(i, { text: plainMaths(out.text) }); // the teacher edits what students will see
          setAiUsed(true);
        },
        onSettled: () => setAssistingAt(null),
      },
    );
  };

  const saveNow = (then?: () => void) =>
    save.mutate(
      { sections, ai_used: aiUsed },
      {
        onSuccess: () => {
          setDirty(false);
          then?.();
        },
      },
    );

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-sm text-muted">{version.course_title}</p>
        <h1 className="font-heading text-3xl font-semibold">{version.lesson_title}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge tone={version.status === "changes_requested" ? "warn" : version.status === "published" ? "success" : "accent"}>
            {STATUS_LABEL[version.status] ?? version.status}
          </Badge>
          <span className="text-muted">
            Version {version.version_no} · by {version.author}
            {version.reviewer ? ` · reviewed by ${version.reviewer}` : ""}
          </span>
          {version.is_ai_draft || aiUsed ? <Badge tone="warn">AI-assisted draft</Badge> : null}
        </div>
      </header>

      {error ? <Notice tone="danger">{errorText(error)}</Notice> : null}

      {version.comments.length ? (
        <Card className="space-y-3">
          <h2 className="font-heading text-lg font-semibold">Reviewer notes</h2>
          {version.comments.map((c, i) => (
            <div key={i} className="border-l-4 border-warn pl-3">
              <p>{c.text}</p>
              <p className="text-sm text-muted">
                {c.author} · {formatDay(c.created_at)}
              </p>
            </div>
          ))}
        </Card>
      ) : null}

      {version.live_sections.length && version.status !== "published" ? (
        <div>
          <Button variant="ghost" className="px-0" onClick={() => setShowLive((v) => !v)} aria-expanded={showLive}>
            {showLive ? "Hide the live lesson" : "Compare with the live lesson"}
          </Button>
          {showLive ? (
            <Card className="mt-2 space-y-4 bg-subtle">
              {version.live_sections.map((s, i) => (
                <div key={i} className="space-y-2">
                  <h3 className="font-semibold">{s.heading}</h3>
                  <RichText text={s.text} />
                </div>
              ))}
            </Card>
          ) : null}
        </div>
      ) : null}

      <ol className="space-y-4">
        {sections.map((s, i) => (
          <li key={i}>
            <Card className="space-y-3">
              {editable ? (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor={`s${i}-heading`} className="block text-sm font-semibold text-fg-soft">
                      Section {i + 1} heading
                    </label>
                    <input
                      id={`s${i}-heading`}
                      className={inputClass}
                      value={s.heading}
                      onChange={(e) => change(i, { heading: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor={`s${i}-text`} className="block text-sm font-semibold text-fg-soft">
                      Text
                    </label>
                    <textarea
                      id={`s${i}-text`}
                      className={`${inputClass} min-h-40`}
                      value={s.text}
                      onChange={(e) => change(i, { text: e.target.value })}
                    />
                  </div>
                  <div className="flex flex-wrap items-end gap-2 rounded-lg bg-accent-soft/50 p-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <label htmlFor={`s${i}-notes`} className="block text-sm font-semibold text-fg-soft">
                        Notes for the AI (optional)
                      </label>
                      <input
                        id={`s${i}-notes`}
                        className={inputClass}
                        placeholder="e.g. use a cricket example, keep it to two paragraphs"
                        value={notes[i] ?? ""}
                        onChange={(e) => setNotes((n) => ({ ...n, [i]: e.target.value }))}
                      />
                    </div>
                    <Button
                      variant="secondary"
                      disabled={!s.heading.trim() || assist.isPending}
                      onClick={() => draft(i)}
                    >
                      {assistingAt === i ? "Drafting…" : "Draft with AI"}
                    </Button>
                  </div>
                  <p className="text-xs text-muted">AI text is a starting point. You stay responsible for every word; a reviewer checks it before students see it.</p>
                </>
              ) : (
                <>
                  <h2 className="font-heading text-lg font-semibold">{s.heading}</h2>
                  <div className="space-y-3">
                    <RichText text={s.text} />
                  </div>
                </>
              )}
            </Card>
          </li>
        ))}
      </ol>

      {editable ? (
        <div className="flex flex-wrap gap-3">
          <Button
            variant="ghost"
            onClick={() => {
              setSections((x) => [...x, { heading: "", text: "" }]);
              setDirty(true);
            }}
          >
            Add a section
          </Button>
          <Button variant="secondary" disabled={save.isPending || !dirty} onClick={() => saveNow()}>
            {save.isPending ? "Saving…" : dirty ? "Save" : "Saved"}
          </Button>
          {version.allowed.submit ? (
            <Button disabled={save.isPending || submit.isPending} onClick={() => saveNow(() => submit.mutate())}>
              Send for review
            </Button>
          ) : null}
        </div>
      ) : null}

      {version.allowed.review ? <ReviewPanel version={version} /> : null}

      {version.allowed.publish ? (
        <Card className="space-y-3 border-success">
          <h2 className="font-heading text-lg font-semibold">Approved — ready to publish</h2>
          <p className="text-sm text-fg-soft">
            Publishing replaces the live lesson for every student and updates what the AI tutor can quote.
          </p>
          <Button disabled={publish.isPending} onClick={() => publish.mutate()}>
            {publish.isPending ? "Publishing…" : "Publish"}
          </Button>
        </Card>
      ) : null}

      {version.status === "in_review" && !version.allowed.review ? (
        <Notice>Sent for review. A reviewer from your subject will check it.</Notice>
      ) : null}
      {version.status === "approved" && !version.allowed.publish ? (
        <Notice>Approved. Your curriculum lead will publish it.</Notice>
      ) : null}
      {version.status === "published" ? <Notice>Published — students see this version now.</Notice> : null}
    </div>
  );
}

function ReviewPanel({ version }: { version: Version }) {
  const [ticks, setTicks] = useState<boolean[]>(version.checklist.map(() => false));
  const [comment, setComment] = useState("");
  const review = useReviewVersion(version.id);
  const all = ticks.every(Boolean);

  return (
    <Card className="space-y-4 border-accent">
      <h2 className="font-heading text-lg font-semibold">Your review</h2>
      {review.isError ? <Notice tone="danger">{errorText(review.error)}</Notice> : null}
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-semibold text-fg-soft">Check each before approving</legend>
        {version.checklist.map((item, i) => (
          <label key={i} className="flex items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 size-4 accent-[var(--color-accent)]"
              checked={ticks[i]}
              onChange={(e) => setTicks((t) => t.map((x, j) => (j === i ? e.target.checked : x)))}
            />
            <span>{item}</span>
          </label>
        ))}
      </fieldset>
      <div className="space-y-1.5">
        <label htmlFor="review-comment" className="block text-sm font-semibold text-fg-soft">
          Comment for the author
        </label>
        <textarea
          id="review-comment"
          className={`${inputClass} min-h-24`}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap gap-3">
        <Button
          disabled={!all || review.isPending}
          onClick={() => review.mutate({ decision: "approve", comment, checklist: ticks })}
        >
          Approve
        </Button>
        <Button
          variant="secondary"
          disabled={!comment.trim() || review.isPending}
          onClick={() => review.mutate({ decision: "request_changes", comment, checklist: ticks })}
        >
          Request changes
        </Button>
      </div>
      {!all ? <p className="text-xs text-muted">Approve unlocks when all {version.checklist.length} checks are ticked.</p> : null}
    </Card>
  );
}
