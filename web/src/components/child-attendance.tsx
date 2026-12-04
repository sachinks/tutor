"use client";

import { Card } from "@/components/ui/card";
import { useChildAttendance } from "@/core/batches";
import { formatDay } from "@/core/format";

const MARK: Record<string, string> = { present: "Present", late: "Late", absent: "Absent" };

/** A child's live-class attendance for their parent (P6, D67). Nothing when they aren't in a batch. */
export function ChildAttendance({ childId }: { childId: string }) {
  const attendance = useChildAttendance(childId);
  if (!attendance.data?.length) return null;
  return (
    <section aria-label="Live classes" className="space-y-3">
      <h2 className="font-heading text-xl font-semibold">Live classes</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {attendance.data.map((b) => (
          <Card key={b.batch_slug} className="space-y-2">
            <p className="font-semibold">{b.batch_title}</p>
            <p className="text-fg-soft">
              Came to {b.present + b.late} of {b.held} classes
              {b.late ? ` · late ${b.late}` : ""}
              {b.absent ? ` · missed ${b.absent}` : ""}
            </p>
            <ul className="flex flex-wrap gap-2 text-xs">
              {b.recent.map((r) => (
                <li
                  key={r.starts_at}
                  className="rounded-full border border-border px-2 py-0.5"
                  title={MARK[r.status] ?? r.status}
                >
                  {formatDay(r.starts_at)} · {MARK[r.status] ?? r.status}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </section>
  );
}
