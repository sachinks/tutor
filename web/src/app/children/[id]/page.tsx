"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

import { ChildAccount } from "@/components/child-account";
import { ChildAttendance } from "@/components/child-attendance";
import { ChildData } from "@/components/child-data";
import { ChildTutor } from "@/components/child-tutor";
import { CourseCard } from "@/components/course-card";
import { ParentAlerts } from "@/components/parent-alerts";
import { WeeklyReport } from "@/components/weekly-report";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { useRequireLogin } from "@/core/auth";
import { ApiError } from "@/core/api";
import { errorText } from "@/core/errors";
import { formatDay } from "@/core/format";
import { CHILD_STATUS, useChildProgress } from "@/core/parent";

const MASTERY = [
  { key: "mastered", label: "Mastered" },
  { key: "developing", label: "Getting there" },
  { key: "weak", label: "Needs practice" },
  { key: "not_started", label: "Not started" },
] as const;

/** One child's progress for their parent (P6, D53): results, courses and tutor topics; chat text only for a
 * serious safety flag (D13, D64). */
export default function ChildPage() {
  const { id } = useParams<{ id: string }>();
  const me = useRequireLogin();
  const progress = useChildProgress(id);

  if (me.isError) return <Page><Notice tone="danger">{errorText(me.error)}</Notice></Page>;
  if (progress.error instanceof ApiError && progress.error.status === 404) {
    return (
      <Page className="space-y-4">
        <h1 className="font-heading text-2xl font-semibold">Child not found</h1>
        <p className="text-fg-soft">This page is only for the child&apos;s parent or guardian.</p>
        <Link href="/home" className="font-semibold text-accent hover:text-accent-hover">
          ← Home
        </Link>
      </Page>
    );
  }
  if (progress.isError) return <Page><Notice tone="danger">{errorText(progress.error)}</Notice></Page>;
  if (!me.data || !progress.data) return <Page><Notice>Loading…</Notice></Page>;

  const { child, courses, mastery, recent_quizzes: quizzes, lessons_finished: finished, streak_days: streak } =
    progress.data;
  // The status in /me changes as soon as the parent pauses; the progress query follows a moment later.
  const status = me.data.children?.find((c) => c.id === child.id)?.status ?? child.status;
  const badge = CHILD_STATUS[status] ?? { label: status, tone: "muted" as const };
  const first = child.full_name.split(" ")[0] ?? child.full_name;
  const skills = MASTERY.reduce((sum, level) => sum + mastery[level.key], 0);

  return (
    <Page className="space-y-6">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href="/home" className="hover:text-accent">
          Home
        </Link>{" "}
        / {child.full_name}
      </nav>

      <header className="flex flex-wrap items-center gap-3">
        <h1 className="font-heading text-3xl font-semibold">{child.full_name}</h1>
        <Badge tone={badge.tone}>{badge.label}</Badge>
        <p className="w-full text-fg-soft">Class {child.class_number}</p>
      </header>

      <ParentAlerts childId={child.id} />

      <dl className="grid grid-cols-3 gap-3">
        {[
          ["Chapters finished", String(finished)],
          ["Days in a row", String(streak)],
          ["Skills mastered", `${mastery.mastered}${skills ? ` of ${skills}` : ""}`],
        ].map(([label, value]) => (
          <Card key={label} className="p-4">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="mt-1 font-heading text-2xl font-semibold">{value}</dd>
          </Card>
        ))}
      </dl>

      {status === "active" ? <WeeklyReport childId={child.id} name={first} /> : null}

      <section aria-label="Courses" className="space-y-3">
        <h2 className="font-heading text-xl font-semibold">Courses</h2>
        {courses.length ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {courses.map((course) => (
              <CourseCard key={course.id} course={course} />
            ))}
          </div>
        ) : (
          <Card>
            <p className="text-fg-soft">{first} hasn&apos;t started a course yet.</p>
          </Card>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-label="Skills" className="space-y-3">
          <h2 className="font-heading text-xl font-semibold">Skills</h2>
          <Card>
            {skills ? (
              <ul className="space-y-2">
                {MASTERY.map((level) => (
                  <li key={level.key} className="flex justify-between gap-3">
                    <span className="text-fg-soft">{level.label}</span>
                    <span className="font-semibold">{mastery[level.key]}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-fg-soft">Skills show up after {first}&apos;s first quiz.</p>
            )}
          </Card>
        </section>

        <section aria-label="Recent quizzes" className="space-y-3">
          <h2 className="font-heading text-xl font-semibold">Recent quizzes</h2>
          <Card>
            {quizzes.length ? (
              <ul className="divide-y divide-border">
                {quizzes.map((quiz) => (
                  <li key={`${quiz.submitted_at}-${quiz.lesson_title}`} className="flex justify-between gap-3 py-2 first:pt-0 last:pb-0">
                    <span className="min-w-0">
                      <span className="block truncate">{quiz.lesson_title}</span>
                      <span className="text-sm text-muted">{formatDay(quiz.submitted_at)}</span>
                    </span>
                    <span className="shrink-0 font-semibold">
                      {quiz.score} / {quiz.max_score}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-fg-soft">No quizzes yet.</p>
            )}
          </Card>
        </section>
      </div>

      <ChildAttendance childId={child.id} />

      <ChildTutor childId={child.id} name={first} />

      <ChildAccount childId={child.id} name={first} status={status} />
      <ChildData childId={child.id} name={first} deletesOn={progress.data.deletes_on} />
    </Page>
  );
}
