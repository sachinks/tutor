"use client";

import clsx from "clsx";
import Link from "next/link";

import { lessonHref } from "@/components/lesson-list";
import { Progress } from "@/components/ui/progress";
import type { CourseDetail, LessonCard } from "@/core/learning";

/** The course's chapters in order, with what is done, the one being read and what can't be opened yet (D49). */
export function ChapterNav({ course, currentId, className }: { course: CourseDetail; currentId: string; className?: string }) {
  const lessons = course.modules.flatMap((m) => m.lessons).filter((l) => l.has_content);
  const finished = lessons.filter((l) => l.finished).length;
  return (
    <nav aria-label="Chapters" className={clsx("rounded-xl border border-border bg-surface p-4", className)}>
      <p className="text-xs font-semibold uppercase tracking-wider text-muted">{course.title}</p>
      {course.enrolled ? (
        <div className="mt-3 space-y-1.5">
          <Progress value={lessons.length ? (100 * finished) / lessons.length : 0} label="course progress" />
          <p className="text-sm text-muted">
            {finished} of {lessons.length} chapters done
          </p>
        </div>
      ) : null}
      <ol className="mt-4 space-y-1">
        {lessons.map((lesson, i) => (
          <ChapterRow key={lesson.id} lesson={lesson} number={i + 1} current={lesson.id === currentId} />
        ))}
      </ol>
    </nav>
  );
}

function ChapterRow({ lesson, number, current }: { lesson: LessonCard; number: number; current: boolean }) {
  const href = lessonHref(lesson);
  const body = (
    <>
      <span
        aria-hidden
        className={clsx(
          "grid size-5 shrink-0 place-items-center rounded-full border-2 text-[10px] font-bold",
          lesson.finished
            ? "border-success bg-success-soft text-success"
            : current
              ? "border-accent bg-accent text-accent-fg"
              : "border-border-strong text-transparent",
        )}
      >
        ✓
      </span>
      <span className="min-w-0 flex-1">
        {number}. {lesson.title}
        {lesson.finished ? <span className="sr-only"> (done)</span> : null}
      </span>
      <span className="text-xs text-muted">{href ? `${lesson.est_minutes} min` : "locked"}</span>
    </>
  );
  const rowClass = clsx(
    "flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-sm",
    current ? "bg-accent-soft font-semibold text-accent-hover" : "text-fg",
  );
  return (
    <li>
      {href ? (
        <Link href={href} aria-current={current ? "page" : undefined} className={clsx(rowClass, !current && "hover:bg-subtle")}>
          {body}
        </Link>
      ) : (
        <span className={clsx(rowClass, "text-muted")}>{body}</span>
      )}
    </li>
  );
}

/** The chapters before and after this one that the student can open, for the links at the end of a chapter. */
export function neighbours(course: CourseDetail, currentId: string) {
  const open = course.modules.flatMap((m) => m.lessons).filter((l) => lessonHref(l) !== null);
  const i = open.findIndex((l) => l.id === currentId);
  return { previous: i > 0 ? open[i - 1] : null, next: i >= 0 && i < open.length - 1 ? open[i + 1] : null };
}
