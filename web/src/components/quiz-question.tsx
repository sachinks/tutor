"use client";

import clsx from "clsx";
import { useState } from "react";

import { inline } from "@/components/rich-text";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
    <Card className="space-y-5">
      <p className="font-mono text-xs text-muted">
        question {item.position}/{total}
      </p>
      <h2 className="text-lg font-medium">{inline(item.stem)}</h2>

      <fieldset disabled={feedback !== null || busy} className="space-y-2">
        <legend className="sr-only">Options</legend>
        {item.options.map((option, i) => {
          const isCorrect = feedback !== null && i === feedback.correct_index;
          const isWrongPick = feedback !== null && !feedback.correct && i === choice;
          return (
            <label
              key={i}
              className={clsx(
                "flex items-start gap-3 rounded-md border p-3 transition",
                feedback === null && "cursor-pointer hover:border-accent",
                isCorrect ? "border-accent" : isWrongPick ? "border-danger" : choice === i ? "border-fg" : "border-border",
              )}
            >
              <input
                type="radio"
                name={`question-${item.position}`}
                className="mt-1 accent-[var(--accent)]"
                checked={choice === i}
                onChange={() => setChoice(i)}
              />
              <span className="flex-1">{inline(option)}</span>
              {isCorrect ? <span className="font-mono text-sm text-accent">✓</span> : null}
              {isWrongPick ? <span className="font-mono text-sm text-danger">✗</span> : null}
            </label>
          );
        })}
      </fieldset>

      {hints.length ? (
        <div className="space-y-1">
          {hints.map((hint, i) => (
            <p key={i} className="text-sm">
              <span className="font-mono text-accent">hint →</span> {hint}
            </p>
          ))}
        </div>
      ) : null}

      {feedback ? (
        <div role="status" className="space-y-2 rounded-md bg-bg/60 p-4">
          <p className={clsx("font-mono text-sm font-semibold", feedback.correct ? "text-accent" : "text-danger")}>
            {feedback.correct ? "✓ correct" : "✗ not quite"}
          </p>
          {feedback.misconception ? <p className="text-sm">{feedback.misconception}</p> : null}
          {feedback.explanation ? <p className="text-sm text-muted">{feedback.explanation}</p> : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        {feedback === null ? (
          <>
            <Button onClick={() => choice !== null && onAnswer(choice)} disabled={choice === null || busy}>
              check
            </Button>
            {hintsLeft > 0 ? (
              <Button variant="ghost" onClick={onHint} disabled={busy}>
                hint ({hintsLeft} left)
              </Button>
            ) : null}
            {hintsLeft > 0 ? <span className="text-xs text-muted">A hint lowers the credit for this question.</span> : null}
          </>
        ) : (
          <Button onClick={onNext} disabled={busy}>
            {isLast ? "see results" : "next question"}
          </Button>
        )}
      </div>
    </Card>
  );
}
