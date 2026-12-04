import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import type { Batch } from "@/core/batches";
import { formatRupees } from "@/core/format";

/** One live batch in a list (D67). */
export function BatchCard({ batch }: { batch: Batch }) {
  return (
    <Link
      href={`/batches/${batch.slug}`}
      className="flex h-full flex-col gap-2 rounded-xl border border-border bg-surface p-5 transition hover:border-accent"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="accent">{batch.mode === "online" ? "Live online" : `At ${batch.centre}`}</Badge>
        {batch.enrolled ? <Badge tone="success">You&apos;re in</Badge> : null}
        {!batch.enrolled && batch.seats_left <= 5 ? (
          <Badge tone="warn">{batch.seats_left ? `${batch.seats_left} seats left` : "Full"}</Badge>
        ) : null}
      </div>
      <h3 className="font-heading text-lg font-semibold">{batch.title}</h3>
      <p className="text-sm text-fg-soft">
        {batch.schedule} · with {batch.teacher.name}
      </p>
      <p className="mt-auto text-sm text-muted">
        {new Date(batch.starts_on).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} –{" "}
        {new Date(batch.ends_on).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} ·{" "}
        {formatRupees(batch.price_paise)}
      </p>
    </Link>
  );
}
