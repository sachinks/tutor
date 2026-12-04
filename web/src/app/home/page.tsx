"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { AccountNotice } from "@/components/account-notice";
import { ApplicationStatus } from "@/components/application-status";
import { AwaitingApproval } from "@/components/awaiting-approval";
import { CourseCard } from "@/components/course-card";
import { InterestCard } from "@/components/interest-card";
import { NextClass } from "@/components/next-class";
import { ParentAlerts } from "@/components/parent-alerts";
import { ParentHome } from "@/components/parent-home";
import { ParentRequests } from "@/components/parent-requests";
import { TodayCard } from "@/components/today-card";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { VerifyContact } from "@/components/verify-contact";
import { useRequireLogin } from "@/core/auth";
import { errorText } from "@/core/errors";
import { useMyCourses, useToday } from "@/core/learning";
import { CONSOLE_FIRST } from "@/core/console";
import { STUDIO_ROLES } from "@/core/studio";

const TEACH_ROLES = new Set(["batch_teacher"]);

export default function HomePage() {
  const me = useRequireLogin();
  const student = me.data?.student ?? null;
  const active = student?.status === "active";
  const courses = useMyCourses(active);
  const today = useToday(active);
  const router = useRouter();
  // Staff land where their work is: admins and operations in the console (A1), teachers and leads in the studio (T3).
  const staff = me.data && me.data.account_type !== "student" && me.data.account_type !== "parent";
  const roles = (me.data?.roles ?? []).map((r) => r.role);
  const staffHome = !staff
    ? null
    : roles.some((r) => CONSOLE_FIRST.has(r))
      ? "/console"
      : roles.some((r) => STUDIO_ROLES.has(r))
        ? "/studio"
        : roles.some((r) => TEACH_ROLES.has(r))
          ? "/teach"
          : null;
  useEffect(() => {
    if (staffHome) router.replace(staffHome);
  }, [staffHome, router]);

  if (me.isError) return <Page><Notice tone="danger">{errorText(me.error)}</Notice></Page>;
  if (!me.data) return <Page><Notice>Loading…</Notice></Page>;

  const contact = me.data.mobile ?? me.data.email ?? "";
  const unverified = student !== null && contact !== "" && !(me.data.mobile_verified || me.data.email_verified);

  return (
    <Page className="space-y-8">
      <h1 className="font-heading text-3xl font-semibold">Hello, {me.data.full_name.split(" ")[0]}</h1>

      {unverified ? <VerifyContact destination={contact} /> : null}

      {me.data.account_type === "parent" ? (
        <>
          <ParentAlerts />
          <ParentRequests />
          <ParentHome items={me.data.children ?? []} />
        </>
      ) : me.data.account_type === "teacher" && !staffHome ? (
        <ApplicationStatus />
      ) : student?.status === "awaiting_consent" ? (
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
          <NextClass />
          <InterestCard />

          <section className="space-y-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-heading text-xl font-semibold">My courses</h2>
              {courses.data?.length ? (
                <Link href="/courses" className="text-sm font-semibold text-accent hover:text-accent-hover">
                  Browse courses
                </Link>
              ) : null}
            </div>
            {courses.isError ? (
              <Notice tone="danger">{errorText(courses.error)}</Notice>
            ) : !courses.data ? (
              <Notice>Loading…</Notice>
            ) : courses.data.length === 0 ? (
              <Card className="space-y-4">
                <p className="text-fg-soft">
                  No courses yet. Every course starts with free chapters: open one and it shows up here.
                </p>
                <Link href="/courses" className={buttonClass("primary")}>
                  Browse courses
                </Link>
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
