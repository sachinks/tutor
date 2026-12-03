"use client";

import clsx from "clsx";
import Link from "next/link";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { Select } from "@/components/ui/select";
import { useMe } from "@/core/auth";
import { type CatalogueItem, useFacets, usePathItems } from "@/core/catalogue";
import { errorText } from "@/core/errors";
import { formatRupees } from "@/core/format";
import { useMyCourses } from "@/core/learning";

/** What each stage is for, in a student's words (the stage names come from the server). */
const STAGE_PROMISE: Record<number, string> = {
  1: "Strong basics in your school subjects, chapter by chapter.",
  2: "Try new areas, like AI, and find what you enjoy.",
  3: "Go deeper into the subjects you chose.",
  4: "Use AI inside maths, science and your other subjects.",
  5: "Advanced projects at the edge of AI.",
};

/** The 5-stage learning path (S1, D59): one journey from foundations to frontier AI, filled with this class's items. */
export default function PathPage() {
  const me = useMe();
  const student = me.data?.student ?? null;
  const facets = useFacets();
  const [chosen, setChosen] = useState<number | null>(null);
  const classNumber = chosen ?? student?.class_number;
  const items = usePathItems(classNumber || undefined, !me.isLoading);
  const mine = useMyCourses(student?.status === "active");
  const progress = new Map(mine.data?.map((c) => [c.slug, c]));

  if (facets.isError || items.isError) {
    return <Page><Notice tone="danger">{errorText(facets.error ?? items.error)}</Notice></Page>;
  }

  const byStage = new Map<number, CatalogueItem[]>();
  for (const item of items.data ?? []) byStage.set(item.path_stage, [...(byStage.get(item.path_stage) ?? []), item]);

  return (
    <Page className="space-y-8">
      <header className="space-y-3">
        <p className="text-sm font-semibold tracking-wider text-accent uppercase">Learning path</p>
        <h1 className="max-w-2xl font-heading text-3xl font-semibold sm:text-4xl">
          From strong foundations to frontier AI, one stage at a time
        </h1>
        <p className="max-w-2xl text-fg-soft">
          Every course sits on one of five stages. Start where you are; each stage builds on the one before. Not sure
          what you enjoy?{" "}
          <Link href="/explore" className="font-semibold text-accent hover:text-accent-hover">
            Take the interest check
          </Link>
          .
        </p>
        <div className="max-w-xs">
          <Select
            label="Class"
            value={classNumber ? String(classNumber) : "all"}
            onChange={(e) => setChosen(e.target.value === "all" ? 0 : Number(e.target.value))}
          >
            <option value="all">All classes</option>
            {facets.data?.classes.map((c) => (
              <option key={c.number} value={String(c.number)}>
                {c.label}
              </option>
            ))}
          </Select>
        </div>
      </header>

      {!facets.data || !items.data ? (
        <Notice>Loading…</Notice>
      ) : (
        <ol className="relative space-y-6 border-l-2 border-border pl-6 sm:pl-8">
          {facets.data.stages.map((stage) => {
            const here = byStage.get(stage.stage) ?? [];
            const started = here.some((i) => progress.has(i.slug));
            return (
              <li key={stage.stage} className="relative">
                <span
                  aria-hidden
                  className={clsx(
                    "absolute top-0.5 -left-[39px] grid size-8 place-items-center rounded-full border-2 font-heading text-sm font-semibold sm:-left-[47px]",
                    started ? "border-accent bg-accent text-accent-fg" : "border-border-strong bg-surface text-fg-soft",
                  )}
                >
                  {stage.stage}
                </span>
                <div className="space-y-3">
                  <div>
                    <h2 className="font-heading text-xl font-semibold">{stage.label}</h2>
                    <p className="text-fg-soft">{STAGE_PROMISE[stage.stage] ?? ""}</p>
                  </div>
                  {here.length === 0 ? (
                    <p className="text-sm text-muted">Courses for this stage are being written.</p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {here.map((item) => {
                        const p = progress.get(item.slug);
                        return (
                          <Link
                            key={item.id}
                            href={item.type === "programme" ? `/programmes/${item.slug}` : `/courses/${item.slug}`}
                            className="space-y-2 rounded-xl border border-border bg-surface p-4 transition hover:border-accent"
                          >
                            <span className="flex items-start justify-between gap-2">
                              <span className="font-semibold">{item.title}</span>
                              {item.type === "programme" ? <Badge tone="accent">Programme</Badge> : null}
                            </span>
                            <span className="block text-sm text-muted">
                              {p?.completed
                                ? "Completed"
                                : p
                                  ? `${p.percent}% done`
                                  : item.price_paise > 0
                                    ? formatRupees(item.price_paise)
                                    : "Free"}
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Page>
  );
}
