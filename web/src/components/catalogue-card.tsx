import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import type { CatalogueItem } from "@/core/catalogue";
import { formatRupees } from "@/core/format";

/** One course in the catalogue; the whole card opens the course page, where the free chapters are. */
export function CatalogueCard({ item, subject }: { item: CatalogueItem; subject: string | null }) {
  const level = item.class_number ? `Class ${item.class_number}` : "All classes";
  return (
    <Link
      href={`/courses/${item.slug}`}
      className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-5 transition hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 font-heading text-lg font-semibold">{item.title}</h3>
        {item.price_paise > 0 ? <Badge>{formatRupees(item.price_paise)}</Badge> : null}
      </div>
      <p className="text-sm text-muted">{subject ? `${level} · ${subject}` : level}</p>
      {item.summary ? <p className="text-fg-soft">{item.summary}</p> : null}
    </Link>
  );
}
