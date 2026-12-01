import Link from "next/link";

import { Card } from "@/components/ui/card";
import { plural } from "@/core/format";
import type { Today } from "@/core/learning";

/** Today's plan from /student/today: one lesson to learn, one skill to review, the streak. */
export function TodayCard({ today }: { today: Today }) {
  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-mono text-sm text-muted">{"// today"}</h2>
        <span className="font-mono text-sm">
          {today.streak_days > 0 ? (
            <>
              <span className="text-accent">{plural(today.streak_days, "day")}</span> streak
            </>
          ) : (
            <span className="text-muted">no streak yet</span>
          )}
        </span>
      </div>
      {today.next_lesson ? (
        <p>
          <span className="font-mono text-accent">learn →</span>{" "}
          <Link href={`/lessons/${today.next_lesson.id}`} className="hover:text-accent hover:underline">
            {today.next_lesson.title}
          </Link>{" "}
          <span className="text-muted">· {today.next_lesson.course_title}</span>
        </p>
      ) : (
        <p className="text-muted">No new lesson planned for today.</p>
      )}
      {today.review ? (
        <p>
          <span className="font-mono text-accent">review →</span>{" "}
          {today.review.lesson_id ? (
            <Link href={`/lessons/${today.review.lesson_id}`} className="hover:text-accent hover:underline">
              {today.review.skill_name}
            </Link>
          ) : (
            today.review.skill_name
          )}{" "}
          <span className="text-muted">· {today.review.level}</span>
        </p>
      ) : null}
    </Card>
  );
}
