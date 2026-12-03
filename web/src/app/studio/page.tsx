"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { useRequireLogin } from "@/core/auth";
import { errorText } from "@/core/errors";
import { formatDay } from "@/core/format";
import { STATUS_LABEL, useStartDraft, useStudioHome } from "@/core/studio";

const ROLE_LABEL: Record<string, string> = {
  author: "Author",
  reviewer: "Reviewer",
  curriculum_lead: "Curriculum lead",
  super_admin: "Super admin",
  batch_teacher: "Batch teacher",
  operations: "Operations",
};

/** The teacher's home in the content studio (T3, D62): what waits for them, and the lessons they work on. */
export default function StudioPage() {
  const me = useRequireLogin();
  const home = useStudioHome();
  const start = useStartDraft();
  const router = useRouter();

  if (me.isError || home.isError) return <Page><Notice tone="danger">{errorText(me.error ?? home.error)}</Notice></Page>;
  if (!home.data) return <Page><Notice>Loading…</Notice></Page>;
  const h = home.data;
  const canReview = h.lessons.some((l) => l.can_review);
  const canPublish = h.lessons.some((l) => l.can_publish);
  // Authors see every lesson they may edit; reviewers and leads only the ones with work in progress.
  const lessons = h.lessons.filter((l) => l.can_author || l.working);

  const queue = (title: string, items: typeof h.to_review, empty: string) => (
    <section aria-label={title} className="space-y-3">
      <h2 className="font-heading text-xl font-semibold">{title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((v) => (
            <li key={v.id}>
              <Link
                href={`/studio/versions/${v.id}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent bg-surface p-4 transition hover:bg-accent-soft"
              >
                <span>
                  <span className="block font-semibold">{v.lesson_title}</span>
                  <span className="text-sm text-muted">
                    {v.course_title} · version {v.version_no} by {v.author}
                    {v.submitted_at ? ` · sent ${formatDay(v.submitted_at)}` : ""}
                  </span>
                </span>
                {v.is_ai_draft ? <Badge tone="warn">AI-assisted</Badge> : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <Page className="space-y-8">
      <header className="space-y-2">
        <p className="text-sm font-semibold tracking-wider text-accent uppercase">Content studio</p>
        <h1 className="font-heading text-3xl font-semibold">Hello, {me.data?.full_name.split(" ")[0]}</h1>
        <div className="flex flex-wrap gap-2">
          {h.roles.map((r) => (
            <Badge key={r} tone="accent">
              {ROLE_LABEL[r] ?? r}
            </Badge>
          ))}
        </div>
      </header>

      {canReview || canPublish ? (
        <div className="grid gap-8 lg:grid-cols-2">
          {canReview ? queue("Waiting for your review", h.to_review, "Nothing to review right now.") : null}
          {canPublish ? queue("Ready to publish", h.to_publish, "Nothing approved and waiting.") : null}
        </div>
      ) : null}

      <section aria-label="Lessons" className="space-y-3">
        <h2 className="font-heading text-xl font-semibold">{canReview || canPublish ? "Lessons in progress" : "Your lessons"}</h2>
        {start.isError ? <Notice tone="danger">{errorText(start.error)}</Notice> : null}
        {lessons.length === 0 ? <p className="text-sm text-muted">No lessons in progress.</p> : null}
        <Card className={lessons.length ? "divide-y divide-border p-0" : "hidden"}>
          {lessons.map((l) => (
            <div key={l.id} role="group" aria-label={l.title} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-semibold">{l.title}</p>
                <p className="text-sm text-muted">
                  {l.course_title}
                  {l.published_version_no ? ` · live: version ${l.published_version_no}` : " · not published yet"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {l.working ? (
                  <>
                    <Badge tone={l.working.status === "changes_requested" ? "warn" : "accent"}>
                      {STATUS_LABEL[l.working.status] ?? l.working.status} · v{l.working.version_no}
                    </Badge>
                    <Link href={`/studio/versions/${l.working.id}`} className="text-sm font-semibold text-accent hover:text-accent-hover">
                      Open
                    </Link>
                  </>
                ) : l.can_author ? (
                  <Button
                    variant="secondary"
                    disabled={start.isPending}
                    onClick={() => start.mutate(l.id, { onSuccess: (v) => router.push(`/studio/versions/${v.id}`) })}
                  >
                    Edit lesson
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </Card>
      </section>
    </Page>
  );
}
