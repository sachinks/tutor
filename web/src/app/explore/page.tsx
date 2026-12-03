"use client";

import clsx from "clsx";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { Progress } from "@/components/ui/progress";
import { useMe } from "@/core/auth";
import { type ExploratoryResult, useExploratory, useSaveResult, useScore } from "@/core/discovery";
import { errorText } from "@/core/errors";
import { formatRupees } from "@/core/format";

/** The exploratory test (S3, D60): 12 questions about what you enjoy, one at a time, then where your interests point. */
export default function ExplorePage() {
  const me = useMe();
  const test = useExploratory();
  const score = useScore();
  const save = useSaveResult();
  const [step, setStep] = useState<number | null>(null); // null = intro
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<ExploratoryResult | null>(null);
  const student = me.data?.student ?? null;

  if (test.isError) return <Page width="narrow"><Notice tone="danger">{errorText(test.error)}</Notice></Page>;
  if (!test.data) return <Page width="narrow"><Notice>Loading…</Notice></Page>;
  const questions = test.data.questions;

  function choose(questionId: string, optionId: string) {
    const next = { ...answers, [questionId]: optionId };
    setAnswers(next);
    if ((step ?? 0) < questions.length - 1) {
      setStep((step ?? 0) + 1);
      return;
    }
    score.mutate(
      { answers: next, ...(student ? { class_number: student.class_number } : {}) },
      { onSuccess: (r) => setResult(r) },
    );
  }

  function restart() {
    setAnswers({});
    setResult(null);
    save.reset();
    setStep(0);
  }

  if (result) {
    const top = result.areas[0];
    return (
      <Page className="space-y-6">
        <header className="space-y-2">
          <p className="text-sm font-semibold tracking-wider text-accent uppercase">Your result</p>
          <h1 className="font-heading text-3xl font-semibold sm:text-4xl">Your interests point to {top?.label}</h1>
          <p className="max-w-2xl text-lg text-fg-soft">{top?.blurb}</p>
        </header>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="space-y-4 p-6">
            <h2 className="font-heading text-lg font-semibold">All four areas</h2>
            {result.areas.map((a) => (
              <div key={a.key} className="space-y-1.5">
                <p className="flex justify-between text-[15px]">
                  <span className={clsx(a.key === top?.key && "font-semibold")}>{a.label}</span>
                  <span className="text-muted">{a.percent}%</span>
                </p>
                <Progress value={a.percent} label={`${a.label} ${a.percent}%`} />
              </div>
            ))}
            <p className="text-sm text-muted">
              This is about what you enjoy, not how good you are. Interests grow and change: take it again any time.
            </p>
          </Card>

          <div className="space-y-4">
            <Card className="space-y-3 p-6">
              <h2 className="font-heading text-lg font-semibold">Where to start</h2>
              {result.suggestions.length ? (
                <ul className="space-y-2">
                  {result.suggestions.map((s) => (
                    <li key={s.slug}>
                      <Link
                        href={`/courses/${s.slug}`}
                        className="flex justify-between gap-3 rounded-lg border border-border p-3 transition hover:border-accent"
                      >
                        <span className="font-semibold">{s.title}</span>
                        <span className="text-sm text-muted">{s.price_paise ? formatRupees(s.price_paise) : "Free"}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-fg-soft">
                  Courses for this area are being written. Meanwhile, the learning path shows what you can start now.
                </p>
              )}
              <Link href="/path" className="text-sm font-semibold text-accent hover:text-accent-hover">
                See the whole learning path →
              </Link>
            </Card>

            <Card className="space-y-3 p-6">
              {save.isSuccess ? (
                <p role="status" className="font-semibold text-success">
                  Saved to your profile.
                </p>
              ) : student?.status === "active" ? (
                <>
                  <p className="text-fg-soft">Keep this result on your profile? Only you and your parent see it.</p>
                  <Button onClick={() => save.mutate(answers)} disabled={save.isPending}>
                    {save.isPending ? "Saving…" : "Save to my profile"}
                  </Button>
                </>
              ) : me.data ? (
                <p className="text-fg-soft">
                  Nothing was saved. Students with a parent&apos;s approval can keep their result on their profile.
                </p>
              ) : (
                <p className="text-fg-soft">
                  Nothing was saved. Students can keep their result on their profile after{" "}
                  <Link href="/login" className="font-semibold text-accent hover:text-accent-hover">
                    logging in
                  </Link>
                  .
                </p>
              )}
              {save.isError ? <p role="alert" className="text-sm text-danger">{errorText(save.error)}</p> : null}
              <Button variant="ghost" onClick={restart}>
                Take it again
              </Button>
            </Card>
          </div>
        </div>
      </Page>
    );
  }

  if (step === null) {
    return (
      <Page width="narrow" className="space-y-6 py-12">
        <p className="text-sm font-semibold tracking-wider text-accent uppercase">Interest check</p>
        <h1 className="font-heading text-3xl font-semibold sm:text-4xl">What do you enjoy? Find your direction.</h1>
        <p className="text-lg text-fg-soft">
          12 quick questions, about 5 minutes. There are no right or wrong answers: pick what sounds most like you.
          You&apos;ll see where your interests point across Science, Commerce, Humanities and AI &amp; Technology.
        </p>
        <Button className="min-h-12 px-8" onClick={() => setStep(0)}>
          Start
        </Button>
        <p className="text-sm text-muted">Nothing is saved unless you choose to save it.</p>
      </Page>
    );
  }

  const question = questions[step];
  if (!question) return null;
  return (
    <Page width="narrow" className="space-y-6 py-10">
      <div className="space-y-2">
        <p className="flex justify-between text-sm text-muted">
          <span>
            Question {step + 1} of {questions.length}
          </span>
          {step > 0 ? (
            <button type="button" className="font-semibold text-accent hover:text-accent-hover" onClick={() => setStep(step - 1)}>
              ← Back
            </button>
          ) : null}
        </p>
        <Progress value={(100 * step) / questions.length} label="Interest check progress" />
      </div>
      <fieldset className="space-y-4" disabled={score.isPending}>
        <legend className="mb-4 font-heading text-2xl font-semibold">{question.text}</legend>
        {question.options.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => choose(question.id, o.id)}
            className={clsx(
              "flex min-h-14 w-full items-center rounded-xl border px-4 text-left text-[17px] transition hover:border-accent",
              answers[question.id] === o.id ? "border-2 border-accent bg-accent-soft" : "border-border bg-surface",
            )}
          >
            {o.text}
          </button>
        ))}
      </fieldset>
      {score.isPending ? <Notice>Working out your result…</Notice> : null}
      {score.isError ? <Notice tone="danger">{errorText(score.error)}</Notice> : null}
    </Page>
  );
}
