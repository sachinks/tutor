import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Today } from "@/core/learning";

/** Today's plan from /student/today: the next chapter (the main action), one skill to review, the streak. */
export function TodayCard({ today }: { today: Today }) {
  return (
    <div className="space-y-4">
      <p className="text-fg-soft">
        {today.streak_days > 0 ? `You're on a ${today.streak_days}-day streak.` : "No streak yet."}{" "}
        One chapter today keeps it going.
      </p>
      {today.next_lesson ? (
        <Card className="flex flex-wrap items-center justify-between gap-6 p-6 sm:p-8">
          <div className="min-w-0 flex-1 basis-80">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">Learn today</p>
            <h2 className="mt-2 font-heading text-2xl font-semibold">{today.next_lesson.title}</h2>
            <p className="mt-1 text-fg-soft">{today.next_lesson.course_title}</p>
          </div>
          <Link href={`/lessons/${today.next_lesson.id}`} className={buttonClass("primary", "min-h-12 px-7")}>
            Start reading
          </Link>
        </Card>
      ) : (
        <Card>
          <p className="text-fg-soft">No new chapter planned for today.</p>
        </Card>
      )}
      {today.review ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="min-w-0">
            <span className="block text-xs font-semibold uppercase tracking-wider text-muted">Worth a quick review</span>
            {today.review.lesson_id ? (
              <Link href={`/lessons/${today.review.lesson_id}`} className="font-semibold text-fg hover:text-accent">
                {today.review.skill_name}
              </Link>
            ) : (
              <span className="font-semibold">{today.review.skill_name}</span>
            )}
          </p>
          <Badge tone="warn">{today.review.level}</Badge>
        </Card>
      ) : null}
    </div>
  );
}
