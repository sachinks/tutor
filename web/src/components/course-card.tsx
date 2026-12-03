import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import type { CourseProgress } from "@/core/learning";

/** One course on the student's home: progress and the next chapter; the whole card opens the course page. */
export function CourseCard({ course }: { course: CourseProgress }) {
  return (
    <Link
      href={`/courses/${course.slug}`}
      className="block rounded-xl border border-border bg-surface p-5 transition hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 truncate font-heading text-lg font-semibold">{course.title}</h3>
        {course.completed ? (
          <Badge tone="success">completed</Badge>
        ) : course.enrolled ? null : (
          <Badge tone="accent">free lessons</Badge>
        )}
      </div>
      <div className="mt-4 space-y-2">
        <Progress value={course.percent} label={`${course.title} progress`} />
        <p className="flex justify-between text-sm text-muted">
          <span>
            {course.lessons_finished}/{course.lessons_total} lessons
          </span>
          <span>{course.percent}%</span>
        </p>
      </div>
      {course.next_lesson && !course.completed ? (
        <p className="mt-3 truncate text-sm text-fg-soft">
          <span className="font-semibold text-accent">Next:</span> {course.next_lesson.title}
        </p>
      ) : !course.enrolled && !course.completed ? (
        // Only free lessons are open and all are done (D52): say so instead of pointing at a locked chapter.
        <p className="mt-3 text-sm text-fg-soft">Free chapters done. The rest comes with the full course.</p>
      ) : null}
    </Link>
  );
}
