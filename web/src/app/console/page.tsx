"use client";

import Link from "next/link";

import { ActivityChart } from "@/components/activity-chart";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { useRequireLogin } from "@/core/auth";
import { useConsoleHome } from "@/core/console";
import { errorText } from "@/core/errors";
import { formatRupees } from "@/core/format";

const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super admin",
  operations: "Operations",
  curriculum_lead: "Curriculum lead",
};

function Stat({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <Card className="space-y-1">
      <p className="text-sm text-muted">{label}</p>
      <p className="font-heading text-3xl font-semibold tabular-nums">{value}</p>
      {note ? <p className="text-xs text-muted">{note}</p> : null}
    </Card>
  );
}

/** Admin home and dashboard (A1, A10; D63): today's queues first, then how learning is going. */
export default function ConsolePage() {
  const me = useRequireLogin();
  const home = useConsoleHome();

  if (me.isError || home.isError) return <Page><Notice tone="danger">{errorText(me.error ?? home.error)}</Notice></Page>;
  if (!home.data) return <Page><Notice>Loading…</Notice></Page>;
  const { numbers: n, queues, activity, courses, mastery, tutor, roles } = home.data;
  const skills = mastery.mastered + mastery.developing + mastery.weak;
  const pct = (x: number) => (skills ? Math.round((x / skills) * 100) : 0);

  return (
    <Page className="space-y-8">
      <header className="space-y-2">
        <p className="text-sm font-semibold tracking-wider text-accent uppercase">Console</p>
        <h1 className="font-heading text-3xl font-semibold">Hello, {me.data?.full_name.split(" ")[0]}</h1>
        <div className="flex flex-wrap gap-2">
          {roles.map((r) => (
            <Badge key={r} tone="accent">
              {ROLE_LABEL[r] ?? r}
            </Badge>
          ))}
        </div>
      </header>

      <section aria-label="Needs attention" className="space-y-3">
        <h2 className="font-heading text-xl font-semibold">Needs attention</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {queues.map((q) => {
            const body = (
              <>
                <span className={q.count ? "font-heading text-2xl font-semibold tabular-nums" : "font-heading text-2xl font-semibold text-muted tabular-nums"}>
                  {q.count}
                </span>
                <span className="text-sm text-fg-soft">{q.label}</span>
              </>
            );
            const cls = "flex h-full items-center gap-4 rounded-xl border bg-surface p-4";
            return (
              <li key={q.key}>
                {q.href && q.count ? (
                  <Link href={q.href} className={`${cls} border-accent transition hover:bg-accent-soft`}>
                    {body}
                  </Link>
                ) : (
                  <div className={`${cls} border-border`}>{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-label="This week" className="space-y-3">
        <h2 className="font-heading text-xl font-semibold">This week</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Learners active" value={n.learners_7d} note={`of ${n.students_active} active students`} />
          <Stat label="Lessons finished" value={n.lessons_finished_7d} />
          <Stat label="Quizzes taken" value={n.quizzes_7d} />
          <Stat label="Questions to the AI tutor" value={n.tutor_questions_7d} />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <ActivityChart title="Lessons finished" days={activity.days} values={activity.lessons_finished} />
        </Card>
        <Card>
          <ActivityChart title="Questions to the AI tutor" days={activity.days} values={activity.tutor_questions} />
        </Card>
      </div>

      <section aria-label="People and money" className="space-y-3">
        <h2 className="font-heading text-xl font-semibold">People{n.revenue_30d_paise !== null && n.revenue_30d_paise !== undefined ? " and money" : ""}</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Active students" value={n.students_active} note={`${n.signups_7d} signed up this week`} />
          <Stat
            label="Waiting for a parent"
            value={n.students_awaiting}
            note={n.students_paused ? `${n.students_paused} paused` : undefined}
          />
          <Stat label="Parents" value={n.parents} />
          {n.revenue_30d_paise !== null && n.revenue_30d_paise !== undefined ? (
            <Stat
              label="Paid in 30 days"
              value={formatRupees(n.revenue_30d_paise)}
              note={`${n.paid_orders_30d ?? 0} orders · demo checkout`}
            />
          ) : (
            <Stat label="Enrolments" value={n.enrolments} />
          )}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="font-heading text-lg font-semibold">Courses</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted">
                <th className="py-1 font-semibold">Course</th>
                <th className="py-1 text-right font-semibold">Enrolled</th>
                <th className="py-1 text-right font-semibold">Lessons this week</th>
              </tr>
            </thead>
            <tbody>
              {courses.map((c) => (
                <tr key={c.slug} className="border-t border-border">
                  <td className="py-2">
                    <Link href={`/courses/${c.slug}`} className="hover:text-accent">
                      {c.title}
                    </Link>
                  </td>
                  <td className="py-2 text-right tabular-nums">{c.enrolled}</td>
                  <td className="py-2 text-right tabular-nums">{c.lessons_finished_7d}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card className="space-y-4">
          <h2 className="font-heading text-lg font-semibold">Skills and the AI tutor</h2>
          <dl className="grid grid-cols-3 gap-3 text-center">
            <div>
              <dt className="text-xs text-muted">Mastered</dt>
              <dd className="font-heading text-2xl font-semibold tabular-nums">{pct(mastery.mastered)}%</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">In progress</dt>
              <dd className="font-heading text-2xl font-semibold tabular-nums">{pct(mastery.developing)}%</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Needs help</dt>
              <dd className="font-heading text-2xl font-semibold tabular-nums">{pct(mastery.weak)}%</dd>
            </div>
          </dl>
          <p className="text-xs text-muted">Of {skills} student–skill pairs with evidence.</p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-border pt-3 text-sm">
            <dt className="text-muted">Tutor replies this week</dt>
            <dd className="text-right tabular-nums">{tutor.replies_7d}</dd>
            <dt className="text-muted">Blocked by safety</dt>
            <dd className="text-right tabular-nums">{tutor.blocked_7d}</dd>
            <dt className="text-muted">Off-topic, steered back</dt>
            <dd className="text-right tabular-nums">{tutor.off_topic_7d}</dd>
            <dt className="text-muted">Average reply time</dt>
            <dd className="text-right tabular-nums">{tutor.avg_latency_ms ? `${(tutor.avg_latency_ms / 1000).toFixed(1)} s` : "—"}</dd>
            <dt className="text-muted">Open safety flags</dt>
            <dd className="text-right tabular-nums">{tutor.flags_open}</dd>
          </dl>
        </Card>
      </div>
      <p className="text-xs text-muted">Updated {new Date(home.data.generated_at).toLocaleTimeString("en-IN")} · refreshes every minute</p>
    </Page>
  );
}
