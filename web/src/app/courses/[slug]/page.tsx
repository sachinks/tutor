"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

import { LessonList } from "@/components/lesson-list";
import { UnlockCard } from "@/components/unlock-card";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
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
      <Page className="space-y-4">
        <Notice tone="danger">
          {notFound ? "Course not found." : "Can't load this course right now. Please try again."}
        </Notice>
        <Link href={me.data ? "/home" : "/"} className="text-sm font-semibold text-accent hover:text-accent-hover">
          ← Back
        </Link>
      </Page>
    );
  }
  if (!course.data) return <Page><Notice>Loading…</Notice></Page>;

  const c = course.data;
  const lessons = c.modules.flatMap((m) => m.lessons).filter((l) => l.has_content);
  const finished = lessons.filter((l) => l.finished).length;
  const percent = lessons.length ? (100 * finished) / lessons.length : 0;

  return (
    <Page className="space-y-6">
      {me.data ? (
        <nav aria-label="Breadcrumb" className="text-sm text-muted">
          <Link href="/home" className="hover:text-accent">
            Home
          </Link>{" "}
          / {c.title}
        </nav>
      ) : null}

      <header className="space-y-2">
        <h1 className="font-heading text-3xl font-semibold">{c.title}</h1>
        {c.boards.length ? <p className="text-sm text-muted">{c.boards.join(" / ")}</p> : null}
        {c.summary ? <p className="max-w-2xl text-fg-soft">{c.summary}</p> : null}
        <div className="flex flex-wrap gap-2 pt-1">
          {c.enrolled ? <Badge tone="accent">enrolled</Badge> : null}
          {!c.enrolled && c.price_paise > 0 ? <Badge>{formatRupees(c.price_paise)}</Badge> : null}
          {c.includes_ai_tutor ? <Badge tone="accent">AI tutor</Badge> : null}
        </div>
      </header>

      {me.data?.student?.status === "active" && c.enrolled === false && c.price_paise > 0 ? (
        <UnlockCard courseId={c.id} title={c.title} pricePaise={c.price_paise} includesTutor={c.includes_ai_tutor} />
      ) : null}

      {me.data?.student?.status === "active" && finished === 0 ? (
        <Link
          href={`/warmup/${c.slug}`}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4 transition hover:border-accent"
        >
          <span>
            <span className="block font-semibold">Not sure you&apos;re ready?</span>
            <span className="text-sm text-muted">A 5-minute warm-up shows what to refresh first, even from earlier classes.</span>
          </span>
          <span className="text-sm font-semibold text-accent">Take the warm-up →</span>
        </Link>
      ) : null}

      {/* Progress only for a course the student is enrolled in or has started; 0/4 on a course they never opened is noise. */}
      {lessons.length && (c.enrolled || finished > 0) ? (
        <div className="space-y-2">
          <Progress value={percent} label="course progress" />
          <p className="text-sm text-muted">
            {finished}/{lessons.length} lessons finished
          </p>
        </div>
      ) : null}

      {c.modules.map((module) => (
        <Card key={module.position} className="p-4 sm:p-6">
          <h2 className="font-heading text-lg font-semibold">
            <span className="text-muted">{module.position}.</span> {module.title}
          </h2>
          <LessonList lessons={module.lessons} enrolled={c.enrolled} />
        </Card>
      ))}
    </Page>
  );
}
