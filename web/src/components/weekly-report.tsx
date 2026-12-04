"use client";

import { RichText } from "@/components/rich-text";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { errorText } from "@/core/errors";
import { plural } from "@/core/format";
import { useChildReport } from "@/core/parent";

function day(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** "This week" on a child's page (P7, D66): a short note, and the facts it was written from, side by side. */
export function WeeklyReport({ childId, name }: { childId: string; name: string }) {
  const report = useChildReport(childId);
  if (report.isError) return <Notice tone="danger">{errorText(report.error)}</Notice>;
  if (!report.data) {
    return (
      <Card>
        <p className="text-sm text-muted">Writing {name}&apos;s weekly note…</p>
      </Card>
    );
  }
  const { facts: f, text, written_by_ai: ai, period_start, period_end } = report.data;
  const facts: [string, string][] = [
    ["Days active", `${f.active_days} of 7`],
    ["Lessons finished", String(f.lessons_finished.length)],
    ["Quizzes", f.quizzes ? `${f.quizzes}${f.average_percent !== null && f.average_percent !== undefined ? ` · ${f.average_percent}% average` : ""}` : "0"],
    ["Questions to the tutor", String(f.tutor_questions)],
  ];

  return (
    <section aria-label="This week" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-heading text-xl font-semibold">This week</h2>
        <span className="text-sm text-muted">
          {day(period_start)} – {day(period_end)}
        </span>
      </div>
      <Card className="grid gap-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-3">
          <div className="space-y-3 text-[15px]">
            <RichText text={text} />
          </div>
          <p className="text-xs text-muted">
            {ai
              ? `Written by AI from ${name}'s learning record: counts and lesson names, never what ${name} wrote. The facts are alongside.`
              : `A summary of ${name}'s learning record.`}
          </p>
        </div>
        <div className="space-y-3 border-t border-border pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-6">
          <dl className="grid grid-cols-2 gap-3">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          {f.newly_mastered.length ? (
            <p className="text-sm">
              <span className="text-muted">Newly mastered: </span>
              {f.newly_mastered.join(", ")}
            </p>
          ) : null}
          {f.needs_practice.length ? (
            <p className="text-sm">
              <span className="text-muted">Needs practice: </span>
              {f.needs_practice.slice(0, 3).join(", ")}
            </p>
          ) : null}
          {f.streak_days ? <p className="text-sm text-muted">{plural(f.streak_days, "day")} in a row</p> : null}
        </div>
      </Card>
    </section>
  );
}
