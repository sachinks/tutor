"use client";

import clsx from "clsx";
import { useState } from "react";

import { inline } from "@/components/rich-text";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { AnswerResult, QuizItem } from "@/core/lesson";

type Props = {
  item: QuizItem;
  total: number;
  hints: string[];
  hintsLeft: number;
  feedback: AnswerResult | null;
  busy: boolean;
  isLast: boolean;
  onHint: () => void;
  onAnswer: (choice: number) => void;
  onNext: () => void;
};

/** One quiz question: pick an option, check it, see the explanation, move on. Hints lower the credit (C2). */
export function QuizQuestion({ item, total, hints, hintsLeft, feedback, busy, isLast, onHint, onAnswer, onNext }: Props) {
  const [choice, setChoice] = useState<number | null>(null);

  return (
    <Card className="space-y-6 sm:p-9">
      <div className="space-y-2">
        <p className="text-sm text-muted">
          Question {item.position} of {total}
        </p>
        <Progress value={(100 * (item.position - 1)) / total} label="quiz progress" />
      </div>
      <h2 className="font-heading text-xl leading-snug font-semibold sm:text-2xl">{inline(item.stem)}</h2>

      <fieldset disabled={feedback !== null || busy} className="space-y-2">
        <legend className="sr-only">Options</legend>
        {item.options.map((option, i) => {
          const isCorrect = feedback !== null && i === feedback.correct_index;
          const isWrongPick = feedback !== null && !feedback.correct && i === choice;
          return (
            <label
              key={i}
              className={clsx(
                "flex min-h-14 items-center gap-3 rounded-xl border px-4 py-3 text-[17px] transition",
                feedback === null && "cursor-pointer hover:border-accent",
                isCorrect
                  ? "border-2 border-success bg-success-soft"
                  : isWrongPick
                    ? "border-2 border-danger bg-danger-soft"
                    : choice === i
                      ? "border-2 border-accent bg-accent-soft"
                      : "border-border-strong",
              )}
            >
              <input
                type="radio"
                name={`question-${item.position}`}
                className="size-5 accent-[var(--accent)]"
                checked={choice === i}
                onChange={() => setChoice(i)}
              />
              <span className="flex-1">{inline(option)}</span>
              {isCorrect ? <span className="font-semibold text-success">✓</span> : null}
              {isWrongPick ? <span className="font-semibold text-danger">✗</span> : null}
            </label>
          );
        })}
      </fieldset>

      {hints.length ? (
        <div className="space-y-1">
          {hints.map((hint, i) => (
            <p key={i} className="rounded-lg bg-warn-soft px-3 py-2 text-[15px] text-warn">
              <span className="font-semibold">Hint:</span> {hint}
            </p>
          ))}
        </div>
      ) : null}

      {feedback ? (
        <div role="status" className="space-y-2 rounded-xl bg-subtle p-4">
          <p className={clsx("font-semibold", feedback.correct ? "text-success" : "text-danger")}>
            {feedback.correct ? "✓ Correct" : "✗ Not quite"}
          </p>
          {feedback.misconception ? <p>{feedback.misconception}</p> : null}
          {feedback.explanation ? <p className="text-fg-soft">{feedback.explanation}</p> : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        {feedback === null ? (
          <>
            {hintsLeft > 0 ? (
              <Button variant="secondary" onClick={onHint} disabled={busy} title="A hint lowers the credit for this question.">
                Show a hint ({hintsLeft} left)
              </Button>
            ) : (
              <span />
            )}
            <Button onClick={() => choice !== null && onAnswer(choice)} disabled={choice === null || busy}>
              Check answer
            </Button>
            {hintsLeft > 0 ? <p className="w-full text-sm text-muted">A hint lowers the credit for this question.</p> : null}
          </>
        ) : (
          <Button onClick={onNext} disabled={busy} className="ml-auto">
            {isLast ? "See results" : "Next question"}
          </Button>
        )}
      </div>
    </Card>
  );
}
