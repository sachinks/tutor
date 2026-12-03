"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { errorText } from "@/core/errors";
import { useChangeParentContact, useResendApproval } from "@/core/signup";

/** Home for a student waiting for a parent (D10): what's happening, and what they can do about it. */
export function AwaitingApproval() {
  const resend = useResendApproval();
  const change = useChangeParentContact();
  const [editing, setEditing] = useState(false);
  const [contact, setContact] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function run(action: () => Promise<{ message?: string }>) {
    setMessage(null);
    try {
      const result = await action();
      setMessage({ ok: true, text: result.message || "Done." });
      return true;
    } catch (error) {
      setMessage({ ok: false, text: errorText(error) });
      return false;
    }
  }

  return (
    <Card className="space-y-4 p-6 sm:p-8">
      <div className="space-y-2">
        <p className="text-xs font-semibold tracking-wider text-accent uppercase">Waiting for your parent</p>
        <h2 className="font-heading text-2xl font-semibold">Almost there</h2>
        <p className="text-fg-soft">
          A parent needs to approve your account before you can start. Ask them to open the approval link we sent.
        </p>
      </div>

      {message ? (
        <p
          role={message.ok ? "status" : "alert"}
          className={message.ok ? "rounded-lg bg-success-soft px-3 py-2 text-success" : "rounded-lg bg-danger-soft px-3 py-2 text-danger"}
        >
          {message.text}
        </p>
      ) : null}

      {editing ? (
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!contact.trim()) return;
            if (await run(() => change.mutateAsync(contact.trim()))) {
              setEditing(false);
              setContact("");
            }
          }}
        >
          <Field
            label="Parent's mobile or email"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            hint="We'll send a new approval link there. The old one stops working."
          />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={change.isPending || !contact.trim()}>
              Send to this contact
            </Button>
            <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => void run(() => resend.mutateAsync())} disabled={resend.isPending}>
            Send the link again
          </Button>
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Change parent&apos;s contact
          </Button>
        </div>
      )}
    </Card>
  );
}
