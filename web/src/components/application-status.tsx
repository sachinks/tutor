"use client";

import { RichText } from "@/components/rich-text";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { ROLE_LABEL, useMyApplication } from "@/core/applications";
import { formatDay } from "@/core/format";

const STEPS = ["Applied", "Under review", "Decision"];

/** A teacher applicant's home (T2, D68): where the application is, and the team's reply. */
export function ApplicationStatus() {
  const app = useMyApplication();
  if (app.isError) return <Notice>No application found for this account.</Notice>;
  if (!app.data) return null;
  const a = app.data;
  const step = a.status === "submitted" ? 1 : 2;
  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-xl font-semibold">Your application to teach</h2>
        <Badge tone={a.status === "approved" ? "success" : a.status === "rejected" ? "muted" : "accent"}>
          {a.status === "submitted" ? "Under review" : a.status === "approved" ? "Approved" : "Not this time"}
        </Badge>
      </div>
      <ol className="grid grid-cols-3 gap-2" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s} className="space-y-1">
            <div className={i <= step ? "h-1.5 rounded-full bg-accent" : "h-1.5 rounded-full bg-subtle"} />
            <span className={i <= step ? "text-sm font-semibold" : "text-sm text-muted"}>{s}</span>
          </li>
        ))}
      </ol>
      <p className="text-fg-soft">
        {a.subject_names.join(", ")} · Classes {a.class_numbers.join(", ")} · {a.roles.map((r) => ROLE_LABEL[r] ?? r).join(", ")}
        <span className="text-muted"> · sent {formatDay(a.created_at)}</span>
      </p>
      {a.status === "submitted" ? (
        <p className="text-sm text-muted">Our team reads every application and replies within a week.</p>
      ) : null}
      {a.status === "approved" ? (
        <p>
          Welcome! You can now: {a.granted.map((g) => `${ROLE_LABEL[g.role] ?? g.role} (${g.subject}${g.class_number ? `, Class ${g.class_number}` : ""})`).join("; ")}.
        </p>
      ) : null}
      {a.note ? (
        <div className="rounded-lg bg-subtle p-3 text-sm">
          <RichText text={a.note} />
        </div>
      ) : null}
    </Card>
  );
}
