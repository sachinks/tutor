"use client";

import Link from "next/link";

import { Card } from "@/components/ui/card";
import { useSavedResult } from "@/core/discovery";

/** On a student's home: their saved interest result (S3), or an invitation to take the check. */
export function InterestCard() {
  const saved = useSavedResult(true);
  if (saved.isLoading || saved.isError) return null;
  const top = saved.data?.areas[0];
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
      {top ? (
        <p>
          <span className="text-sm text-muted">Your interests point to</span>
          <span className="block font-heading text-lg font-semibold">{top.label}</span>
        </p>
      ) : (
        <p>
          <span className="block font-semibold">What do you enjoy?</span>
          <span className="text-sm text-muted">12 quick questions show where your interests point.</span>
        </p>
      )}
      <Link href="/explore" className="text-sm font-semibold text-accent hover:text-accent-hover">
        {top ? "Take it again" : "Take the interest check"} →
      </Link>
    </Card>
  );
}
