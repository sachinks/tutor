"use client";

import { AccountNotice } from "@/components/account-notice";
import { CourseCard } from "@/components/course-card";
import { TodayCard } from "@/components/today-card";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { ApiError } from "@/core/api";
import { useRequireLogin } from "@/core/auth";
import { useMyCourses, useToday } from "@/core/learning";

function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : "Can't reach TUTOR right now. Please try again.";
}

export default function HomePage() {
  const me = useRequireLogin();
  const student = me.data?.student ?? null;
  const active = student?.status === "active";
  const courses = useMyCourses(active);
  const today = useToday(active);

  if (me.isError) return <Notice tone="danger">{errorText(me.error)}</Notice>;
  if (!me.data) return <Notice>loading…</Notice>;

  return (
    <div className="space-y-6">
      <h1 className="font-mono text-2xl font-semibold">
        hello, <span className="text-accent">{me.data.full_name.split(" ")[0]}</span>
      </h1>

      {!active ? (
        <AccountNotice studentStatus={student?.status ?? null} />
      ) : (
        <>
          {today.isError ? (
            <Notice tone="danger">{errorText(today.error)}</Notice>
          ) : today.data ? (
            <TodayCard today={today.data} />
          ) : null}

          <section className="space-y-3">
            <h2 className="font-mono text-sm text-muted">{"// my courses"}</h2>
            {courses.isError ? (
              <Notice tone="danger">{errorText(courses.error)}</Notice>
            ) : !courses.data ? (
              <Notice>loading…</Notice>
            ) : courses.data.length === 0 ? (
              <Card>
                <p className="text-sm text-muted">
                  No courses yet. Courses you enrol in, or start through a free lesson, show up here.
                </p>
              </Card>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {courses.data.map((course) => (
                  <CourseCard key={course.id} course={course} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
