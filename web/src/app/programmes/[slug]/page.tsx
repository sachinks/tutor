"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

import { UnlockCard } from "@/components/unlock-card";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { ApiError } from "@/core/api";
import { useMe } from "@/core/auth";
import { useProgramme } from "@/core/catalogue";
import { formatRupees, plural } from "@/core/format";
import { useMyCourses } from "@/core/learning";

/** A programme page (D59): the courses it bundles, the saving, and (for a student) asking a parent to unlock it. */
export default function ProgrammePage() {
  const { slug } = useParams<{ slug: string }>();
  const me = useMe();
  const active = me.data?.student?.status === "active";
  const programme = useProgramme(slug);
  const mine = useMyCourses(active);

  if (programme.isError) {
    const notFound = programme.error instanceof ApiError && programme.error.status === 404;
    return (
      <Page className="space-y-4">
        <Notice tone="danger">{notFound ? "Programme not found." : "Can't load this programme right now."}</Notice>
        <Link href="/courses" className="text-sm font-semibold text-accent hover:text-accent-hover">
          ← All courses
        </Link>
      </Page>
    );
  }
  if (!programme.data) return <Page><Notice>Loading…</Notice></Page>;

  const p = programme.data;
  const separately = p.courses.reduce((sum, c) => sum + c.price_paise, 0);
  const saving = separately - p.price_paise;
  const enrolled = new Set(mine.data?.filter((c) => c.enrolled).map((c) => c.slug));
  const ownsAll = p.courses.length > 0 && p.courses.every((c) => enrolled.has(c.slug));

  return (
    <Page className="space-y-6">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href="/courses" className="hover:text-accent">
          Courses
        </Link>{" "}
        / {p.title}
      </nav>
      <header className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Badge tone="accent">Programme</Badge>
          <Link href="/path" className="rounded-full bg-subtle px-2.5 py-0.5 text-xs font-semibold text-fg-soft hover:text-accent">
            Stage {p.path_stage} · {p.path_stage_label}
          </Link>
          {p.class_number ? <Badge>Class {p.class_number}</Badge> : null}
        </div>
        <h1 className="font-heading text-3xl font-semibold">{p.title}</h1>
        {p.summary ? <p className="max-w-2xl text-fg-soft">{p.summary}</p> : null}
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <section aria-label="Included courses" className="space-y-3">
          <h2 className="font-heading text-xl font-semibold">{plural(p.courses.length, "course")} included</h2>
          <ul className="space-y-3">
            {p.courses.map((c) => (
              <li key={c.slug}>
                <Link
                  href={`/courses/${c.slug}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4 transition hover:border-accent"
                >
                  <span className="font-semibold">{c.title}</span>
                  <span className="flex shrink-0 items-center gap-2 text-sm text-muted">
                    {enrolled.has(c.slug) ? <Badge tone="success">yours</Badge> : null}
                    {c.required ? null : <Badge>optional</Badge>}
                    {c.price_paise > 0 ? formatRupees(c.price_paise) : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <aside className="space-y-4">
          <Card className="space-y-3 p-5">
            <p className="text-sm text-muted">Programme price</p>
            <p className="font-heading text-3xl font-semibold">{formatRupees(p.price_paise)}</p>
            {saving > 0 ? (
              <p className="text-sm text-success">
                Save {formatRupees(saving)} against {formatRupees(separately)} for the courses separately.
              </p>
            ) : null}
            <p className="text-sm text-fg-soft">Every chapter, every quiz and the AI tutor in all included courses.</p>
          </Card>
          {active && !ownsAll && p.price_paise > 0 ? (
            <UnlockCard
              courseId={p.id}
              title={p.title}
              pricePaise={p.price_paise}
              includesTutor
              productType="programme"
              what={`All ${plural(p.courses.length, "course")}, every chapter, quizzes and the AI tutor`}
            />
          ) : null}
          {ownsAll ? <Notice>You have every course in this programme.</Notice> : null}
        </aside>
      </div>
    </Page>
  );
}
