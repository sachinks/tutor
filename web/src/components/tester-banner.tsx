"use client";

import { useSite } from "@/core/site";

/** On a demo with made-up data: say so on every page, so nobody types in real details (D47, D55). */
export function TesterBanner() {
  const site = useSite();
  if (!site.data?.demo) return null;
  return (
    <p role="note" className="bg-warn-soft px-4 print:hidden py-1.5 text-center text-sm text-warn">
      Test version with made-up data. Please don&apos;t enter real personal details.
    </p>
  );
}
