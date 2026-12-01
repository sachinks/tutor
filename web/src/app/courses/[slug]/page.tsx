"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

import { LessonList } from "@/components/lesson-list";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Progress } from "@/components/ui/progress";
import { ApiError } from "@/core/api";
import { useMe } from "@/core/auth";
import { formatRupees } from "@/core/format";
import { useCourse } from "@/core/learning";

/** Public course page. Logged-in students with consent also see enrolment, lesson access and what they finished. */
export default function CoursePage() {
  const { slug } = useParams<{ slug: string }>();
  const me = useMe();
  const course = useCourse(slug);

  if (course.isError) {
    const notFound = course.error instanceof ApiError && course.error.status === 404;
    return (
      <div className="space-y-4">
        <Notice tone="danger">
          {notFound ? "Course not found." : "Can't load this course right now. Please try again."}
        </Notice>
        <Link href={me.data ? "/home" : "/"} className="font-mono text-sm text-accent hover:underline">
          ← back
        </Link>
      </div>
    );
  }
  if (!course.data) return <Notice>loading…</Notice>;

  const c = course.data;
  const lessons = c.modules.flatMap((m) => m.lessons).filter((l) => l.has_content);
  const finished = lessons.filter((l) => l.finished).length;
  const percent = lessons.length ? (100 * finished) / lessons.length : 0;

  return (
    <div className="space-y-6">
      {me.data ? (
        <Link href="/home" className="font-mono text-sm text-muted hover:text-accent">
          ← home
        </Link>
      ) : null}

      <header className="space-y-2">
        <h1 className="font-mono text-2xl font-semibold">{c.title}</h1>
        {c.boards.length ? <p className="font-mono text-xs text-muted">{c.boards.join(" / ")}</p> : null}
        {c.summary ? <p className="text-sm">{c.summary}</p> : null}
        <div className="flex flex-wrap gap-2 pt-1">
          {c.enrolled ? <Badge tone="accent">enrolled</Badge> : null}
          {!c.enrolled && c.price_paise > 0 ? <Badge>{formatRupees(c.price_paise)}</Badge> : null}
          {c.includes_ai_tutor ? <Badge>ai tutor</Badge> : null}
        </div>
      </header>

      {/* Progress only for a course the student is enrolled in or has started; 0/4 on a course they never opened is noise. */}
      {lessons.length && (c.enrolled || finished > 0) ? (
        <div className="space-y-2">
          <Progress value={percent} label="course progress" />
          <p className="font-mono text-xs text-muted">
            {finished}/{lessons.length} lessons finished
          </p>
        </div>
      ) : null}

      {c.modules.map((module) => (
        <Card key={module.position} className="p-4 sm:p-6">
          <h2 className="font-mono text-sm text-muted">
            {String(module.position).padStart(2, "0")} · {module.title}
          </h2>
          <LessonList lessons={module.lessons} enrolled={c.enrolled} />
        </Card>
      ))}
    </div>
  );
}
