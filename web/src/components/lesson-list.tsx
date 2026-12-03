import clsx from "clsx";
import Link from "next/link";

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

/** Where a lesson row links to, or null when it can't be opened (locked, no content yet). Visitors can open
 * free lessons as a preview. */
export function lessonHref(lesson: LessonCard): string | null {
  if (!lesson.has_content) return null;
  const open = lesson.access === "free" || lesson.access === "open" || (lesson.access == null && lesson.is_free);
  return open ? `/lessons/${lesson.id}` : null;
}

export function LessonList({ lessons, enrolled }: { lessons: LessonCard[]; enrolled?: boolean | null }) {
  return (
    <ol className="divide-y divide-border">
      {lessons.map((lesson) => {
        const label = lessonLabel(lesson, enrolled);
        const href = lessonHref(lesson);
        const title = (
          <>
            {lesson.title}
            {lesson.finished ? (
              <>
                {" "}
                <span className="sr-only">(finished)</span>
              </>
            ) : null}
          </>
        );
        return (
          <li key={lesson.id} className="flex items-center gap-3 py-3">
            <span
              aria-hidden
              className={clsx(
                "grid size-6 shrink-0 place-items-center rounded-full border-2 text-xs font-bold",
                lesson.finished ? "border-success bg-success-soft text-success" : "border-border-strong text-transparent",
              )}
            >
              ✓
            </span>
            {href ? (
              <Link href={href} className="min-w-0 flex-1 truncate font-medium hover:text-accent">
                {title}
              </Link>
            ) : (
              <span className="min-w-0 flex-1 truncate text-muted">{title}</span>
            )}
            <span className="text-sm text-muted">{lesson.est_minutes} min</span>
            {label ? <Badge tone={label === "free" ? "accent" : "muted"}>{label}</Badge> : null}
          </li>
        );
      })}
    </ol>
  );
}
