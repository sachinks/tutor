import Link from "next/link";

import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { QuizResult } from "@/core/lesson";

const percent = (score: number) => `${Math.round(score * 100)}%`;

/** After submitting: score, how each skill moved, and where to go next. */
export function QuizResultView({ result, courseSlug }: { result: QuizResult; courseSlug: string }) {
  return (
    <Card className="space-y-5">
      <div>
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Your result</h2>
        <p className="font-heading text-4xl font-semibold">
          <span className="text-accent">{result.score}</span> / {result.max_score}
        </p>
      </div>

      {result.course_completed ? (
        <p role="status" className="rounded-xl bg-success-soft p-3 font-semibold text-success">
          Course completed. Well done!
        </p>
      ) : null}

      {result.skill_changes.length ? (
        <ul className="space-y-1">
          {result.skill_changes.map((change) => (
            <li key={change.skill} className="flex justify-between gap-3 text-sm">
              <span>{change.name}</span>
              <span className="text-muted">
                {percent(change.before)} →{" "}
                <span className={change.after >= change.before ? "text-accent" : "text-danger"}>{percent(change.after)}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-wrap gap-3">
        {result.next_lesson_id ? (
          <Link href={`/lessons/${result.next_lesson_id}`} className={buttonClass("primary")}>
            Next chapter →
          </Link>
        ) : null}
        <Link href={`/courses/${courseSlug}`} className={buttonClass("secondary")}>
          Back to course
        </Link>
      </div>
    </Card>
  );
}
