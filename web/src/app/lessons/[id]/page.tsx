"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import { LessonContent } from "@/components/lesson-content";
import { TutorPanel } from "@/components/tutor-chat";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { useMe } from "@/core/auth";
import { errorText } from "@/core/errors";
import { type LessonMode, type Section, useFinishLesson, useLesson } from "@/core/lesson";

/** A lesson. Students with parental consent get the full lesson (progress recorded, quiz); everyone else gets the
 * public preview, which only exists for the course's free module. */
export default function LessonPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const me = useMe();
  const mode: LessonMode | null = me.isPending ? null : me.data?.student?.status === "active" ? "full" : "preview";
  const lesson = useLesson(id, mode);
  const finish = useFinishLesson(id);

  if (lesson.isError) {
    return (
      <div className="space-y-4">
        <Notice tone="danger">{errorText(lesson.error)}</Notice>
        <button onClick={() => router.back()} className="font-mono text-sm text-accent hover:underline">
          ← back
        </button>
      </div>
    );
  }
  if (!lesson.data) return <Notice>loading…</Notice>;

  const l = lesson.data;
  return (
    <article className="space-y-8">
      <header className="space-y-2">
        <Link href={`/courses/${l.course_slug}`} className="font-mono text-sm text-muted hover:text-accent">
          ← {l.course_title || "course"}
        </Link>
        {l.module_title ? <p className="font-mono text-xs text-muted">{l.module_title}</p> : null}
        <h1 className="font-mono text-2xl font-semibold">{l.title}</h1>
        {l.skills.length ? (
          <div className="flex flex-wrap gap-2 pt-1">
            {l.skills.map((skill) => (
              <Badge key={skill.code}>{skill.name}</Badge>
            ))}
          </div>
        ) : null}
      </header>

      <LessonContent sections={l.sections as Section[]} />

      <Card className="space-y-3">
        {mode === "preview" ? (
          <>
            <p className="text-sm">
              {me.data
                ? "Progress and quizzes are for student accounts with parent approval."
                : "This is a free preview. Log in as a student to save your progress and take the quiz."}
            </p>
            {!me.data ? (
              <Link href="/login" className={buttonClass("primary")}>
                log in
              </Link>
            ) : null}
          </>
        ) : l.has_quiz ? (
          <>
            <p className="text-sm text-muted">
              {l.quiz_in_progress
                ? "You have started this lesson's quiz. Finish it to see your result."
                : "Check what you learnt. Taking the quiz also finishes this lesson."}
            </p>
            <Link href={`/lessons/${l.id}/quiz`} className={buttonClass("primary")}>
              {l.quiz_in_progress ? "continue the quiz →" : "take the quiz →"}
            </Link>
          </>
        ) : finish.data ? (
          <div role="status" className="space-y-3">
            <p className="font-mono text-sm text-accent">
              ✓ lesson finished{finish.data.course_completed ? " · course completed. well done!" : ""}
            </p>
            {finish.data.next_lesson_id ? (
              <Link href={`/lessons/${finish.data.next_lesson_id}`} className={buttonClass("primary")}>
                next lesson →
              </Link>
            ) : (
              <Link href={`/courses/${l.course_slug}`} className={buttonClass("ghost")}>
                back to course
              </Link>
            )}
          </div>
        ) : (
          <>
            {finish.isError ? <Notice tone="danger">{errorText(finish.error)}</Notice> : null}
            <Button onClick={() => finish.mutate()} disabled={finish.isPending}>
              mark as finished
            </Button>
          </>
        )}
      </Card>

      {mode === "full" ? (
        <TutorPanel lessonId={l.id} courseSlug={l.course_slug} quizOpen={l.quiz_in_progress} />
      ) : null}
    </article>
  );
}
