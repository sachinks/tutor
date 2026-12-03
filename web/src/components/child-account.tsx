"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { errorText } from "@/core/errors";
import { useConsentChange } from "@/core/parent";

/**
 * Pause a child's account (withdraw consent) or turn it back on (consent again), P8. Pausing asks once more, because
 * it stops the child at once; turning back on is one tap. The server records both with the time and IP.
 */
export function ChildAccount({ childId, name, status }: { childId: string; name: string; status: string }) {
  const change = useConsentChange(childId);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function run(action: "withdraw" | "restore") {
    setMessage(null);
    try {
      await change.mutateAsync(action);
      setMessage({ ok: true, text: action === "withdraw" ? `${name}'s account is paused.` : `${name} can learn again.` });
      setConfirming(false);
    } catch (error) {
      setMessage({ ok: false, text: errorText(error) });
    }
  }

  return (
    <Card className="space-y-4">
      <h2 className="font-heading text-lg font-semibold">{name}&apos;s account</h2>
      {status === "active" ? (
        confirming ? (
          <div className="space-y-3">
            <p className="text-fg-soft">
              {name} won&apos;t be able to open lessons, take quizzes or use the tutor until you turn the account back
              on. Their progress is kept.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button
                variant="secondary"
                className="border-danger text-danger hover:border-danger hover:text-danger"
                onClick={() => void run("withdraw")}
                disabled={change.isPending}
              >
                {change.isPending ? "Pausing…" : "Pause the account"}
              </Button>
              <Button variant="ghost" onClick={() => setConfirming(false)} disabled={change.isPending}>
                Keep it on
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-fg-soft">Learning is on. You can pause it at any time.</p>
            <Button variant="secondary" onClick={() => setConfirming(true)}>
              Pause {name}&apos;s account
            </Button>
          </div>
        )
      ) : status === "paused" ? (
        <div className="space-y-3">
          <p className="text-fg-soft">
            Paused. Turning it back on gives your approval again under the current terms, and {name} can continue where
            they left off.
          </p>
          <Button onClick={() => void run("restore")} disabled={change.isPending}>
            {change.isPending ? "Turning on…" : "Turn the account back on"}
          </Button>
        </div>
      ) : (
        <p className="text-fg-soft">This account can&apos;t be changed from here.</p>
      )}
      {message ? (
        <p
          role={message.ok ? "status" : "alert"}
          className={
            message.ok
              ? "rounded-lg bg-success-soft px-3 py-2 text-sm text-success"
              : "rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger"
          }
        >
          {message.text}
        </p>
      ) : null}
    </Card>
  );
}
