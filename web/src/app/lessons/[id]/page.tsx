"use client";

import clsx from "clsx";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import { ChapterNav, neighbours } from "@/components/chapter-nav";
import { LessonContent } from "@/components/lesson-content";
import { TutorDock } from "@/components/tutor-dock";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { useMe } from "@/core/auth";
import { errorText } from "@/core/errors";
import { useCourse } from "@/core/learning";
import { type LessonMode, type Section, useFinishLesson, useLesson } from "@/core/lesson";

/** A chapter (D49): the course's chapters on the left, the text in the middle and the tutor on the right on wide
 * screens; on phones the text alone, with the tutor one tap away. Students with parental consent get the full
 * lesson (progress, quiz, tutor); everyone else gets the public preview of the course's free module. */
export default function LessonPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const me = useMe();
  const mode: LessonMode | null = me.isPending ? null : me.data?.student?.status === "active" ? "full" : "preview";
  const lesson = useLesson(id, mode);
  const finish = useFinishLesson(id);
  const course = useCourse(lesson.data?.course_slug ?? "");

  if (lesson.isError) {
    return (
      <Page className="space-y-4">
        <Notice tone="danger">{errorText(lesson.error)}</Notice>
        <button onClick={() => router.back()} className="text-sm font-semibold text-accent hover:text-accent-hover">
          ← Back
        </button>
      </Page>
    );
  }
  // Wait for the course too: it decides the layout (chapter list, tutor column), and showing the text first would
  // make it jump sideways when the tutor arrives.
  if (!lesson.data || course.isLoading) return <Page><Notice>Loading…</Notice></Page>;

  const l = lesson.data;
  const c = course.data;
  const showTutor = mode === "full" && c?.includes_ai_tutor === true;
  const around = c ? neighbours(c, l.id) : { previous: null, next: null };

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:py-8">
      <div
        className={clsx(
          "grid items-start gap-6",
          showTutor ? "lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[250px_minmax(0,1fr)_380px]" : "xl:grid-cols-[250px_minmax(0,1fr)]",
        )}
      >
        {c ? <ChapterNav course={c} currentId={l.id} className="sticky top-6 hidden xl:block" /> : null}

        <article className="mx-auto w-full max-w-[760px] min-w-0 space-y-8 rounded-xl border border-border bg-surface px-5 py-8 sm:px-10 lg:px-12">
          <header className="space-y-3">
            <nav aria-label="Breadcrumb" className="text-sm text-muted">
              <Link href={`/courses/${l.course_slug}`} className="hover:text-accent">
                {l.course_title || "Course"}
              </Link>
              {l.module_title ? <> / {l.module_title}</> : null}
            </nav>
            <h1 className="font-heading text-3xl leading-tight font-semibold sm:text-[34px]">{l.title}</h1>
            {l.skills.length ? (
              <div className="flex flex-wrap gap-2">
                {l.skills.map((skill) => (
                  <Badge key={skill.code} className="shrink">
                    {skill.name}
                  </Badge>
                ))}
              </div>
            ) : null}
          </header>

          <LessonContent sections={l.sections as Section[]} />

          {chapterEnd()}

          {around.previous || around.next ? (
            <div className="flex flex-wrap justify-between gap-3 text-[15px]">
              {around.previous ? (
                <Link href={`/lessons/${around.previous.id}`} className="text-accent hover:text-accent-hover">
                  ← {around.previous.title}
                </Link>
              ) : (
                <span />
              )}
              {around.next ? (
                <Link href={`/lessons/${around.next.id}`} className="font-semibold text-accent hover:text-accent-hover">
                  Next: {around.next.title} →
                </Link>
              ) : null}
            </div>
          ) : null}
        </article>

        {showTutor ? <TutorDock lessonId={l.id} courseSlug={l.course_slug} quizOpen={l.quiz_in_progress} /> : null}
      </div>
    </div>
  );

  /** The end of the chapter: the quiz (which also finishes the chapter), "mark as finished", or the preview note. */
  function chapterEnd() {
    const box = "space-y-3 rounded-xl bg-accent-soft p-5 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-4 sm:space-y-0 sm:px-6";
    if (mode === "preview") {
      return (
        <section className={box}>
          <p className="text-[15px] text-fg-soft">
            {me.data
              ? "Progress and quizzes are for student accounts with parent approval."
              : "This is a free preview. Log in as a student to save your progress and take the quiz."}
          </p>
          {!me.data ? (
            <Link href="/login" className={buttonClass("primary")}>
              Log in
            </Link>
          ) : null}
        </section>
      );
    }
    if (l.has_quiz) {
      return (
        <section aria-label="Check what you learnt" className={box}>
          <div>
            <p className="font-heading text-lg font-semibold">Check what you learnt</p>
            <p className="text-sm text-fg-soft">
              {l.quiz_in_progress
                ? "You have started this chapter's quiz. Finish it to see your result."
                : "Taking the quiz also finishes this chapter."}
            </p>
          </div>
          <Link href={`/lessons/${l.id}/quiz`} className={buttonClass("primary")}>
            {l.quiz_in_progress ? "Continue quiz" : "Start quiz"}
          </Link>
        </section>
      );
    }
    if (finish.data) {
      return (
        <section role="status" className={box}>
          <p className="font-semibold text-success">
            ✓ Chapter finished{finish.data.course_completed ? " · course completed. Well done!" : ""}
          </p>
          {finish.data.next_lesson_id ? (
            <Link href={`/lessons/${finish.data.next_lesson_id}`} className={buttonClass("primary")}>
              Next chapter →
            </Link>
          ) : (
            <Link href={`/courses/${l.course_slug}`} className={buttonClass("secondary")}>
              Back to course
            </Link>
          )}
        </section>
      );
    }
    return (
      <section className={box}>
        <p className="text-[15px] text-fg-soft">Done reading? Mark the chapter as finished to keep your progress.</p>
        {finish.isError ? <Notice tone="danger">{errorText(finish.error)}</Notice> : null}
        <Button onClick={() => finish.mutate()} disabled={finish.isPending}>
          Mark as finished
        </Button>
      </section>
    );
  }
}
