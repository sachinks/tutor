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
        <p className="font-mono text-xs text-muted">{"// result"}</p>
        <p className="font-mono text-3xl font-semibold">
          <span className="text-accent">{result.score}</span>/{result.max_score}
        </p>
      </div>

      {result.course_completed ? (
        <p role="status" className="rounded-md border border-accent p-3 font-mono text-sm text-accent">
          course completed. well done!
        </p>
      ) : null}

      {result.skill_changes.length ? (
        <ul className="space-y-1">
          {result.skill_changes.map((change) => (
            <li key={change.skill} className="flex justify-between gap-3 text-sm">
              <span>{change.name}</span>
              <span className="font-mono text-muted">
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
            next lesson →
          </Link>
        ) : null}
        <Link href={`/courses/${courseSlug}`} className={buttonClass("ghost")}>
          back to course
        </Link>
      </div>
    </Card>
  );
}
