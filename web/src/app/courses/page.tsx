"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { CatalogueCard } from "@/components/catalogue-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { Select } from "@/components/ui/select";
import { useMe } from "@/core/auth";
import { type CatalogueFilters, subjectName, useCatalogue, useFacets } from "@/core/catalogue";
import { errorText } from "@/core/errors";
import { plural } from "@/core/format";

const ALL = "all";

/**
 * The course catalogue (D51). Filters live in the URL so Back and shared links keep them. With no filter in the URL a
 * student sees their own class and board; "All …" is written to the URL explicitly so it survives a reload.
 */
function Catalogue() {
  const me = useMe();
  const facets = useFacets();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const student = me.data?.student ?? null;
  const classValue = params.get("class") ?? (student ? String(student.class_number) : ALL);
  const boardValue = params.get("board") ?? (student?.board || ALL);
  const subjectValue = params.get("subject") ?? ALL;

  const filters: CatalogueFilters = {};
  if (classValue !== ALL && Number(classValue) > 0) filters.class_number = Number(classValue);
  if (boardValue !== ALL) filters.board = boardValue;
  if (subjectValue !== ALL) filters.subject = subjectValue;

  // Wait for `me`: a student's defaults decide the first query, and a list that reshuffles after it loads is worse.
  const items = useCatalogue(filters, !me.isLoading);

  function choose(key: "class" | "board" | "subject", value: string) {
    const next = new URLSearchParams(params.toString());
    next.set("class", classValue);
    next.set("board", boardValue);
    next.set("subject", subjectValue);
    next.set(key, value);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  const results = items.data?.pages.flatMap((page) => page.results) ?? [];
  const total = items.data?.pages[0]?.total ?? 0;
  const filtered = Object.keys(filters).length > 0;

  return (
    <Page className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-heading text-3xl font-semibold">Courses</h1>
        <p className="max-w-2xl text-fg-soft">The first chapters of every course are free to read.</p>
      </header>

      <form aria-label="Filter courses" className="grid gap-4 sm:grid-cols-3" onSubmit={(e) => e.preventDefault()}>
        <Select label="Class" value={classValue} onChange={(e) => choose("class", e.target.value)}>
          <option value={ALL}>All classes</option>
          {facets.data?.classes.map((c) => (
            <option key={c.number} value={String(c.number)}>
              {c.label}
            </option>
          ))}
        </Select>
        <Select label="Board" value={boardValue} onChange={(e) => choose("board", e.target.value)}>
          <option value={ALL}>All boards</option>
          {facets.data?.boards.map((b) => (
            <option key={b.code} value={b.code}>
              {b.code /* "CBSE": what students call it, and the full name doesn't fit a third of a row */}
            </option>
          ))}
        </Select>
        <Select label="Subject" value={subjectValue} onChange={(e) => choose("subject", e.target.value)}>
          <option value={ALL}>All subjects</option>
          {facets.data?.disciplines.map((d) => (
            <optgroup key={d.slug} label={d.name}>
              {d.subjects.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.name}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </form>

      {items.isError ? (
        <Notice tone="danger">{errorText(items.error)}</Notice>
      ) : !items.data ? (
        <Notice>Loading…</Notice>
      ) : results.length === 0 ? (
        <Card className="space-y-3">
          <p className="text-fg-soft">No courses match these filters yet.</p>
          {filtered ? (
            <Link href={`${pathname}?class=${ALL}&board=${ALL}&subject=${ALL}`} className="font-semibold text-accent hover:text-accent-hover">
              Show all courses
            </Link>
          ) : null}
        </Card>
      ) : (
        <section aria-label="Results" className="space-y-4">
          <p role="status" className="text-sm text-muted">
            {plural(total, "result")}
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((item) => (
              <CatalogueCard key={item.id} item={item} subject={subjectName(facets.data, item.subject)} />
            ))}
          </div>
          {items.hasNextPage ? (
            <Button variant="secondary" onClick={() => void items.fetchNextPage()} disabled={items.isFetchingNextPage}>
              {items.isFetchingNextPage ? "Loading…" : "Show more courses"}
            </Button>
          ) : null}
        </section>
      )}
    </Page>
  );
}

export default function CoursesPage() {
  // useSearchParams needs a Suspense boundary so Next can prerender the page shell.
  return (
    <Suspense fallback={<Page><Notice>Loading…</Notice></Page>}>
      <Catalogue />
    </Suspense>
  );
}
