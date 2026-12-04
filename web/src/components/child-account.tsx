"use client";

import { useState } from "react";

import { ConsentTerms } from "@/components/consent-terms";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { errorText } from "@/core/errors";
import { useConsentChange, useCurrentConsent } from "@/core/parent";

/**
 * Pause a child's account (withdraw consent) or turn it back on (consent again), P8. Pausing asks once more, because
 * it stops the child at once. Turning back on is consent, so the parent reads the current terms and ticks first (D54).
 * The server records both with the time and IP.
 */
export function ChildAccount({ childId, name, status }: { childId: string; name: string; status: string }) {
  const change = useConsentChange(childId);
  const [confirming, setConfirming] = useState(false);
  const consent = useCurrentConsent(status === "paused" && confirming);
  const version = consent.data?.consent_version;
  // The tick belongs to the version it was given under: new terms (after 409 consent_changed) need a new tick.
  const [agreedTo, setAgreedTo] = useState<string | null>(null);
  const agreed = version !== undefined && agreedTo === version;
  const setAgreed = (on: boolean) => setAgreedTo(on && version ? version : null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function openStep() {
    setMessage(null); // the last result ("…is paused.") no longer describes what is on screen
    setConfirming(true);
  }

  async function run(action: "withdraw" | "restore") {
    setMessage(null);
    try {
      if (action === "withdraw") await change.mutateAsync({ action });
      else if (version) await change.mutateAsync({ action, consentVersion: version });
      else return;
      setMessage({ ok: true, text: action === "withdraw" ? `${name}'s account is paused.` : `${name} can learn again.` });
      setConfirming(false);
      setAgreed(false);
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
              on. Their progress is kept for 30 days; after that their data is deleted unless you turn the account back on.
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
            <Button variant="secondary" onClick={() => openStep()}>
              Pause {name}&apos;s account
            </Button>
          </div>
        )
      ) : status === "paused" ? (
        confirming ? (
          <div className="space-y-4">
            {consent.isError ? (
              <p role="alert" className="text-danger">{errorText(consent.error)}</p>
            ) : !consent.data ? (
              <p className="text-muted">Loading the terms…</p>
            ) : (
              <>
                <ConsentTerms text={consent.data.consent_text} version={consent.data.consent_version} />
                <label className="flex cursor-pointer items-start gap-3 text-[15px] leading-relaxed">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => setAgreed(e.target.checked)}
                    className="mt-1 size-5 shrink-0 accent-[var(--accent)]"
                  />
                  <span>I am {name}&apos;s parent or guardian and I agree to the terms above.</span>
                </label>
                <div className="flex flex-wrap gap-3">
                  <Button onClick={() => void run("restore")} disabled={!agreed || change.isPending}>
                    {change.isPending ? "Turning on…" : "Agree and turn it on"}
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirming(false)} disabled={change.isPending}>
                    Not now
                  </Button>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-fg-soft">
              Paused. Turning it back on gives your approval again, under the current terms, and {name} continues
              where they left off.
            </p>
            <Button onClick={() => openStep()}>Turn the account back on</Button>
          </div>
        )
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
