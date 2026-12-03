"use client";

import Link from "next/link";

import { buttonClass, Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDecline, useParentRequests } from "@/core/commerce";
import { errorText } from "@/core/errors";
import { formatRupees } from "@/core/format";
import { useSite } from "@/core/site";

/** Courses the parent's children asked to unlock (P4): pay through the checkout, or decline. Hidden when there are none. */
export function ParentRequests() {
  const requests = useParentRequests();
  const decline = useDecline();
  const canPay = useSite().data?.demo_payments === true;
  const pending = requests.data?.filter((r) => r.status === "pending") ?? [];
  if (pending.length === 0) return null;

  return (
    <section aria-label="Requests" className="space-y-3">
      <h2 className="font-heading text-xl font-semibold">Waiting for you</h2>
      {pending.map((r) => (
        <Card key={r.id} className="flex flex-wrap items-center justify-between gap-4 border-accent p-5">
          <div className="min-w-0 space-y-1">
            <p className="font-semibold">
              {r.child_name.split(" ")[0]} asked to unlock {r.title}
            </p>
            <p className="text-sm text-muted">
              Every chapter, quizzes and the AI tutor · {formatRupees(r.price_paise)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => decline.mutate(r.id)} disabled={decline.isPending}>
              Not now
            </Button>
            {canPay ? (
              <Link href={`/checkout/${r.id}`} className={buttonClass("primary")}>
                Review and pay
              </Link>
            ) : (
              <span className="self-center text-sm text-muted">Payments aren&apos;t available here yet.</span>
            )}
          </div>
        </Card>
      ))}
      {decline.isError ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(decline.error)}
        </p>
      ) : null}
    </section>
  );
}
