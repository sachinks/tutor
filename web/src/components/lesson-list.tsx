import clsx from "clsx";

import { Badge } from "@/components/ui/badge";
import type { LessonCard } from "@/core/learning";

/** What a lesson's badge says. access is null for visitors and non-students: then only "free" is known.
 * An enrolled student can open every lesson, so "free" means nothing to them and is left out. */
export function lessonLabel(lesson: LessonCard, enrolled?: boolean | null): "soon" | "locked" | "free" | null {
  if (!lesson.has_content) return "soon";
  if (lesson.access === "locked") return "locked";
  if (enrolled) return null;
  if (lesson.access === "free" || (lesson.access == null && lesson.is_free)) return "free";
  return null;
}

export function LessonList({ lessons, enrolled }: { lessons: LessonCard[]; enrolled?: boolean | null }) {
  return (
    <ol className="divide-y divide-border">
      {lessons.map((lesson) => {
        const label = lessonLabel(lesson, enrolled);
        return (
          <li key={lesson.id} className="flex items-center gap-3 py-3">
            <span aria-hidden className={clsx("w-4 font-mono", lesson.finished ? "text-accent" : "text-muted")}>
              {lesson.finished ? "✓" : "·"}
            </span>
            <span className={clsx("min-w-0 flex-1 truncate", label === "soon" || label === "locked" ? "text-muted" : "")}>
              {lesson.title}
              {lesson.finished ? <span className="sr-only"> (finished)</span> : null}
            </span>
            <span className="font-mono text-xs text-muted">{lesson.est_minutes} min</span>
            {label ? <Badge tone={label === "free" ? "accent" : "muted"}>{label}</Badge> : null}
          </li>
        );
      })}
    </ol>
  );
}
