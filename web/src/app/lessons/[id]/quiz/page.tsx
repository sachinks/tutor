"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";

import { QuizQuestion } from "@/components/quiz-question";
import { QuizResultView } from "@/components/quiz-result";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { useRequireLogin } from "@/core/auth";
import { errorText } from "@/core/errors";
import { type AnswerResult, type QuizResult, useAnswer, useHint, useLesson, useQuiz, useSubmitQuiz } from "@/core/lesson";

/** The lesson quiz, one question at a time. A half-done quiz resumes where it stopped (the API keeps the attempt). */
export default function QuizPage() {
  const { id } = useParams<{ id: string }>();
  const me = useRequireLogin();
  const active = me.data?.student?.status === "active";
  const lesson = useLesson(id, active ? "full" : null);
  const [result, setResult] = useState<QuizResult | null>(null);
  const quiz = useQuiz(id, active && result === null); // never start another attempt after submitting
  const attemptId = quiz.data?.attempt_id ?? "";
  const hint = useHint(attemptId);
  const answer = useAnswer(attemptId);
  const submit = useSubmitQuiz(attemptId, id);

  const [index, setIndex] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<AnswerResult | null>(null);
  const [hints, setHints] = useState<Record<number, string[]>>({});
  const [hintsLeft, setHintsLeft] = useState<Record<number, number>>({});
  const [error, setError] = useState<string | null>(null);

  if (me.data && !active) return <Notice tone="danger">Quizzes are for student accounts with parent approval.</Notice>;
  if (quiz.isError) {
    return (
      <div className="space-y-4">
        <Notice tone="danger">{errorText(quiz.error)}</Notice>
        <Link href={`/lessons/${id}`} className="font-mono text-sm text-accent hover:underline">
          ← back to the lesson
        </Link>
      </div>
    );
  }
  if (!quiz.data) return <Notice>loading…</Notice>;

  const items = quiz.data.items;
  const courseSlug = lesson.data?.course_slug ?? "";
  const firstOpen = items.findIndex((item) => !item.answered);
  const current = index ?? firstOpen;
  const item = current >= 0 ? items[current] : undefined;
  const isLast = current >= items.length - 1;
  const busy = hint.isPending || answer.isPending || submit.isPending;

  function finishQuiz() {
    setError(null);
    submit.mutate(undefined, { onSuccess: setResult, onError: (e) => setError(errorText(e)) });
  }

  function next() {
    setFeedback(null);
    if (isLast) finishQuiz();
    else setIndex(current + 1);
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <Link href={`/lessons/${id}`} className="font-mono text-sm text-muted hover:text-accent">
          ← {lesson.data?.title ?? "lesson"}
        </Link>
        <h1 className="font-mono text-2xl font-semibold">
          <span className="text-accent">?</span> quiz
        </h1>
      </header>

      {error ? <Notice tone="danger">{error}</Notice> : null}

      {result ? (
        <QuizResultView result={result} courseSlug={courseSlug} />
      ) : item ? (
        <QuizQuestion
          key={item.position}
          item={item}
          total={items.length}
          hints={hints[item.position] ?? []}
          hintsLeft={hintsLeft[item.position] ?? item.hints_available - item.hints_used}
          feedback={feedback}
          busy={busy}
          isLast={isLast}
          onHint={() => {
            setError(null);
            hint.mutate(item.position, {
              onSuccess: (h) => {
                setHints((all) => ({ ...all, [item.position]: [...(all[item.position] ?? []), h.hint] }));
                setHintsLeft((all) => ({ ...all, [item.position]: h.hints_left }));
              },
              onError: (e) => setError(errorText(e)),
            });
          }}
          onAnswer={(choice) => {
            setError(null);
            answer.mutate(
              { position: item.position, choice_index: choice },
              { onSuccess: setFeedback, onError: (e) => setError(errorText(e)) },
            );
          }}
          onNext={next}
        />
      ) : (
        <Card className="space-y-3">
          <p className="text-sm">All questions are answered. Submit to see your result.</p>
          <Button onClick={finishQuiz} disabled={busy}>
            see results
          </Button>
        </Card>
      )}
    </div>
  );
}
