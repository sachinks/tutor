"use client";

import { AccountNotice } from "@/components/account-notice";
import { AwaitingApproval } from "@/components/awaiting-approval";
import { CourseCard } from "@/components/course-card";
import { TodayCard } from "@/components/today-card";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { VerifyContact } from "@/components/verify-contact";
import { useRequireLogin } from "@/core/auth";
import { errorText } from "@/core/errors";
import { useMyCourses, useToday } from "@/core/learning";

export default function HomePage() {
  const me = useRequireLogin();
  const student = me.data?.student ?? null;
  const active = student?.status === "active";
  const courses = useMyCourses(active);
  const today = useToday(active);

  if (me.isError) return <Page><Notice tone="danger">{errorText(me.error)}</Notice></Page>;
  if (!me.data) return <Page><Notice>Loading…</Notice></Page>;

  const contact = me.data.mobile ?? me.data.email ?? "";
  const unverified = student !== null && contact !== "" && !(me.data.mobile_verified || me.data.email_verified);

  return (
    <Page className="space-y-8">
      <h1 className="font-heading text-3xl font-semibold">Hello, {me.data.full_name.split(" ")[0]}</h1>

      {unverified ? <VerifyContact destination={contact} /> : null}

      {student?.status === "awaiting_consent" ? (
        <AwaitingApproval />
      ) : !active ? (
        <AccountNotice studentStatus={student?.status ?? null} />
      ) : (
        <>
          {today.isError ? (
            <Notice tone="danger">{errorText(today.error)}</Notice>
          ) : today.data ? (
            <TodayCard today={today.data} />
          ) : null}

          <section className="space-y-4">
            <h2 className="font-heading text-xl font-semibold">My courses</h2>
            {courses.isError ? (
              <Notice tone="danger">{errorText(courses.error)}</Notice>
            ) : !courses.data ? (
              <Notice>Loading…</Notice>
            ) : courses.data.length === 0 ? (
              <Card>
                <p className="text-fg-soft">
                  No courses yet. Courses you enrol in, or start through a free lesson, show up here.
                </p>
              </Card>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {courses.data.map((course) => (
                  <CourseCard key={course.id} course={course} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </Page>
  );
}
