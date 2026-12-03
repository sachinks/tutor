"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";

import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { Progress } from "@/components/ui/progress";
import { useRequireLogin } from "@/core/auth";
import { type Warmup, useAnswerWarmup, useStartWarmup } from "@/core/discovery";
import { errorText } from "@/core/errors";
import { useCourse } from "@/core/learning";

/** The warm-up check (S6, D61): a few questions before a course, stepping down to earlier classes when needed. */
export default function WarmupPage() {
  const { slug } = useParams<{ slug: string }>();
  const me = useRequireLogin();
  const course = useCourse(slug);
  const start = useStartWarmup();
  const answer = useAnswerWarmup();
  const [w, setW] = useState<Warmup | null>(null);
  const error = start.error ?? answer.error;

  if (!me.data || !course.data) return <Page width="narrow"><Notice>Loading…</Notice></Page>;
  const title = course.data.title;

  if (!w) {
    return (
      <Page width="narrow" className="space-y-6 py-12">
        <p className="text-sm font-semibold tracking-wider text-accent uppercase">Warm-up · {title}</p>
        <h1 className="font-heading text-3xl font-semibold sm:text-4xl">Find out what you&apos;re ready for</h1>
        <p className="text-lg text-fg-soft">
          A few questions, about 5 minutes. When something is shaky, the next question checks the idea it rests on,
          often from an earlier class. At the end you&apos;ll see what you&apos;re ready for and exactly what to
          refresh.
        </p>
        <p className="text-fg-soft">It isn&apos;t a test: there are no marks, and no right or wrong is shown as you go.</p>
        <Button className="min-h-12 px-8" disabled={start.isPending} onClick={() => start.mutate(slug, { onSuccess: setW })}>
          {start.isPending ? "Starting…" : "Start the warm-up"}
        </Button>
        {error ? <Notice tone="danger">{errorText(error)}</Notice> : null}
      </Page>
    );
  }

  if (w.status === "done" && w.result) {
    const r = w.result;
    const refresh = r.skills.filter((s) => !s.ready);
    const allReady = refresh.length === 0;
    return (
      <Page className="space-y-6">
        <header className="space-y-2">
          <p className="text-sm font-semibold tracking-wider text-accent uppercase">Warm-up result · {title}</p>
          <h1 className="font-heading text-3xl font-semibold">
            {allReady ? "You're ready. Jump straight in." : `You're ready for ${r.ready_count} of ${r.course_skill_count} skills`}
          </h1>
          <p className="max-w-2xl text-fg-soft">
            {allReady
              ? "You know what this course builds on. Your answers are now part of your skills record."
              : "Refresh the ideas below first; the course will feel much easier. Your answers are now part of your skills record, so Today will suggest the right review."}
          </p>
        </header>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="space-y-3 p-6">
            <h2 className="font-heading text-lg font-semibold">Skills checked</h2>
            <ul className="space-y-2">
              {r.skills.map((s) => (
                <li key={s.code} className="flex items-center justify-between gap-3">
                  <span>
                    {s.name}
                    {s.in_this_course ? null : <span className="ml-2 text-xs text-muted">earlier class</span>}
                  </span>
                  <span className={s.ready ? "text-sm font-semibold text-success" : "text-sm font-semibold text-warn"}>
                    {s.ready ? "Ready" : "Refresh"}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="space-y-3 p-6">
            <h2 className="font-heading text-lg font-semibold">{allReady ? "Start here" : "Refresh these first"}</h2>
            {r.bridge_lessons.length ? (
              <ul className="space-y-2">
                {r.bridge_lessons.map((l) => (
                  <li key={l.lesson_id}>
                    <Link
                      href={l.open ? `/lessons/${l.lesson_id}` : `/courses/${l.course_slug}`}
                      className="block rounded-lg border border-border p-3 transition hover:border-accent"
                    >
                      <span className="block font-semibold">{l.title}</span>
                      <span className="text-sm text-muted">
                        {l.course_title}
                        {l.open ? "" : " · on the course page"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
            <Link href={`/courses/${slug}`} className={buttonClass(allReady ? "primary" : "secondary")}>
              Go to {title}
            </Link>
          </Card>
        </div>
      </Page>
    );
  }

  const q = w.question;
  if (!q) return null;
  return (
    <Page width="narrow" className="space-y-6 py-10">
      <div className="space-y-2">
        <p className="text-sm text-muted">
          Warm-up · {title} · question {w.asked + 1} (at most {w.max_questions})
        </p>
        <Progress value={(100 * w.asked) / w.max_questions} label="Warm-up progress" />
      </div>
      <fieldset className="space-y-3" disabled={answer.isPending}>
        <legend className="mb-4 font-heading text-2xl font-semibold">{q.stem}</legend>
        {q.options.map((option, i) => (
          <button
            key={i}
            type="button"
            onClick={() => answer.mutate({ id: w.id, choice: i }, { onSuccess: setW })}
            className="flex min-h-14 w-full items-center rounded-xl border border-border bg-surface px-4 text-left text-[17px] transition hover:border-accent"
          >
            {option}
          </button>
        ))}
      </fieldset>
      {error ? <Notice tone="danger">{errorText(error)}</Notice> : null}
    </Page>
  );
}
