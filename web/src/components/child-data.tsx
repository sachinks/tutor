"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { errorText } from "@/core/errors";
import { downloadChildData, useDeleteChild } from "@/core/parent";

function day(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}

/** A child's data (P8, D69): download everything, or delete it — after 30 days, or at once. */
export function ChildData({ childId, name, deletesOn }: { childId: string; name: string; deletesOn?: string | null }) {
  const del = useDeleteChild(childId);
  const router = useRouter();
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirm, setConfirm] = useState("");
  const matches = confirm.trim().toLowerCase() === name.toLowerCase();

  return (
    <Card className="space-y-4">
      <h2 className="font-heading text-lg font-semibold">{name}&apos;s data</h2>
      {deletesOn ? (
        <Notice tone="danger">
          {name}&apos;s data will be deleted on {day(deletesOn)} unless you turn the account back on.
        </Notice>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <Button
          variant="secondary"
          disabled={downloading}
          onClick={async () => {
            setDownloading(true);
            setDownloadError(null);
            try {
              await downloadChildData(childId, name);
            } catch (e) {
              setDownloadError(errorText(e));
            } finally {
              setDownloading(false);
            }
          }}
        >
          {downloading ? "Preparing…" : "Download all data"}
        </Button>
        {deleting ? null : (
          <Button variant="ghost" className="text-danger hover:bg-danger-soft" onClick={() => setDeleting(true)}>
            Delete {name}&apos;s data
          </Button>
        )}
      </div>
      {downloadError ? <Notice tone="danger">{downloadError}</Notice> : null}
      <p className="text-xs text-muted">
        The download has {name}&apos;s profile, consents, courses, progress, quizzes, skills, live classes, weekly notes
        and tutor topics (flagged chats in full).
      </p>
      {deleting ? (
        <div className="space-y-3 rounded-lg border border-danger p-4">
          <p className="text-fg-soft">
            The account pauses at once. In 30 days we delete {name}&apos;s name, contact details, progress, quizzes and
            tutor chats. We keep the record of your consent and any receipts, without {name}&apos;s name.
          </p>
          <Field label={`Type ${name} to confirm`} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          {del.isError ? <Notice tone="danger">{errorText(del.error)}</Notice> : null}
          <div className="flex flex-wrap gap-3">
            <Button
              variant="secondary"
              className="border-danger text-danger hover:border-danger hover:text-danger"
              disabled={!matches || del.isPending}
              onClick={() => del.mutate({ confirm, now: false }, { onSuccess: () => setDeleting(false) })}
            >
              Pause now, delete in 30 days
            </Button>
            <Button
              variant="ghost"
              className="text-danger hover:bg-danger-soft"
              disabled={!matches || del.isPending}
              onClick={() => del.mutate({ confirm, now: true }, { onSuccess: () => router.push("/home") })}
            >
              Delete now
            </Button>
            <Button variant="ghost" onClick={() => setDeleting(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
