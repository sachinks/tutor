"use client";

import { BatchCard } from "@/components/batch-card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { useBatches } from "@/core/batches";
import { errorText } from "@/core/errors";

/** Live classes (D7, D8, D67): small groups with a teacher, online for everyone and at centres in Kolkata. */
export default function BatchesPage() {
  const batches = useBatches();
  return (
    <Page className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-heading text-3xl font-semibold">Live classes</h1>
        <p className="max-w-2xl text-fg-soft">
          A teacher and a small group, twice a week online or at a centre in Kolkata. The course&apos;s lessons, quizzes and
          AI tutor come with it while the batch runs.
        </p>
      </header>
      {batches.isError ? <Notice tone="danger">{errorText(batches.error)}</Notice> : null}
      {batches.data ? (
        batches.data.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {batches.data.map((b) => (
              <BatchCard key={b.id} batch={b} />
            ))}
          </div>
        ) : (
          <Notice>No live classes for your class right now.</Notice>
        )
      ) : (
        <Notice>Loading…</Notice>
      )}
    </Page>
  );
}
