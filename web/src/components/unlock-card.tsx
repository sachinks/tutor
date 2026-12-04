"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAskToUnlock, useMyRequests } from "@/core/commerce";
import { errorText } from "@/core/errors";
import { formatRupees } from "@/core/format";

/** On a course the student can't fully open yet: ask a parent to unlock it (S7). The parent pays on their home. */
export function UnlockCard({
  courseId,
  title,
  pricePaise,
  includesTutor,
  productType = "course",
  what,
}: {
  courseId: string;
  title: string;
  pricePaise: number;
  includesTutor: boolean;
  productType?: "course" | "programme" | "batch";
  what?: string; // what the price buys, when it isn't one course's chapters
}) {
  const requests = useMyRequests(true);
  const ask = useAskToUnlock();
  const latest = requests.data?.find((r) => r.product_id === courseId);
  const pending = latest?.status === "pending";
  const declined = latest?.status === "declined";

  return (
    <Card className="space-y-3 border-accent bg-accent-soft p-5 sm:p-6">
      <p className="font-heading text-lg font-semibold">
        {pending ? "Request sent to your parent" : `Unlock all of ${title}`}
      </p>
      <p className="text-fg-soft">
        {pending
          ? "They'll see it on their TUTOR home and can unlock it in a minute. You can keep reading the free chapters."
          : declined
            ? "Your parent said not now. You can ask again whenever you're ready."
            : what
              ? `${what} for ${formatRupees(pricePaise)}, paid by a parent.`
              : `The first chapters are free. Every chapter${includesTutor ? ", the AI tutor" : ""} and all quizzes for ${formatRupees(pricePaise)}, paid by a parent.`}
      </p>
      {pending ? null : (
        <Button
          onClick={() => ask.mutate({ product_type: productType, product_id: courseId })}
          disabled={ask.isPending || requests.isLoading}
        >
          {ask.isPending ? "Sending…" : declined ? "Ask again" : "Ask a parent to unlock"}
        </Button>
      )}
      {ask.isError ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(ask.error)}
        </p>
      ) : null}
    </Card>
  );
}
