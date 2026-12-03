"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import type { Relationship } from "@/core/signup";

function ServerError({ text }: { text?: string | null }) {
  return text ? (
    <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
      {text}
    </p>
  ) : null;
}

const parentSchema = z.object({
  full_name: z.string().trim().min(1, "Enter your name.").max(150),
  contact: z.string().trim().min(1, "Enter your mobile number or email."),
  password: z.string().min(8, "Use at least 8 characters.").max(128),
});
export type ParentSignupFormValues = z.infer<typeof parentSchema>;

/** A parent's account, created from the approval link. Use the contact the link was sent to. */
export function ParentSignupForm({
  onSubmit,
  serverError,
}: {
  onSubmit: (values: ParentSignupFormValues) => Promise<void>;
  serverError?: string | null;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ParentSignupFormValues>({
    resolver: zodResolver(parentSchema),
    defaultValues: { full_name: "", contact: "", password: "" },
  });
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <Field label="Your name" autoComplete="name" error={errors.full_name?.message} {...register("full_name")} />
      <Field
        label="Your mobile or email"
        autoComplete="username"
        hint="The one this link was sent to."
        error={errors.contact?.message}
        {...register("contact")}
      />
      <Field
        label="Password"
        type="password"
        autoComplete="new-password"
        hint="At least 8 characters."
        error={errors.password?.message}
        {...register("password")}
      />
      <ServerError text={serverError} />
      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? "Creating your account…" : "Create parent account"}
      </Button>
    </form>
  );
}

/** The 6-digit code sent to the parent's mobile or email. */
export function VerifyCodeForm({
  destination,
  onVerify,
  onResend,
  resending,
  serverError,
  notice,
}: {
  destination: string;
  onVerify: (code: string) => Promise<void>;
  onResend: () => void;
  resending: boolean;
  serverError?: string | null;
  notice?: string | null;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!code.trim()) return;
        setBusy(true);
        try {
          await onVerify(code.trim());
        } finally {
          setBusy(false);
        }
      }}
    >
      <p className="text-fg-soft">
        We sent a 6-digit code to <strong className="text-fg">{destination}</strong>. It proves this contact is yours.
      </p>
      <Field
        label="Code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={10}
        value={code}
        onChange={(e) => setCode(e.target.value)}
      />
      <ServerError text={serverError} />
      {notice ? (
        <p role="status" className="rounded-lg bg-success-soft px-3 py-2 text-sm text-success">
          {notice}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="button" variant="ghost" onClick={onResend} disabled={resending}>
          Send a new code
        </Button>
        <Button type="submit" disabled={busy || !code.trim()}>
          {busy ? "Checking…" : "Verify"}
        </Button>
      </div>
    </form>
  );
}

const RELATIONSHIPS: { value: Relationship; label: string }[] = [
  { value: "mother", label: "Mother" },
  { value: "father", label: "Father" },
  { value: "guardian", label: "Guardian" },
  { value: "other", label: "Other" },
];

/** The consent itself: the current consent text, who the parent is to the child, and an explicit tick. */
export function ApproveForm({
  childName,
  consentText,
  consentVersion,
  onApprove,
  serverError,
}: {
  childName: string;
  consentText: string;
  consentVersion: string;
  onApprove: (relationship: Relationship) => Promise<void>;
  serverError?: string | null;
}) {
  const [relationship, setRelationship] = useState<Relationship>("mother");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!agreed) return;
        setBusy(true);
        try {
          await onApprove(relationship);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2 className="font-heading text-lg font-semibold">What you&apos;re agreeing to</h2>
      <div
        tabIndex={0}
        aria-label="Consent text"
        className="max-h-64 space-y-2 overflow-y-auto rounded-lg bg-subtle p-4 text-[15px] leading-relaxed whitespace-pre-line text-fg-soft"
      >
        {consentText}
      </div>
      <p className="text-xs text-muted">Version {consentVersion}</p>
      <Select
        label={`You are ${childName}'s`}
        value={relationship}
        onChange={(e) => setRelationship(e.target.value as Relationship)}
      >
        {RELATIONSHIPS.map((r) => (
          <option key={r.value} value={r.value}>
            {r.label}
          </option>
        ))}
      </Select>
      <label className="flex cursor-pointer items-start gap-3 text-[15px] leading-relaxed">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          className="mt-1 size-5 shrink-0 accent-[var(--accent)]"
        />
        <span>I am {childName}&apos;s parent or guardian and I agree to the terms above.</span>
      </label>
      <ServerError text={serverError} />
      <Button type="submit" className="min-h-12 w-full" disabled={!agreed || busy}>
        {busy ? "Approving…" : `Approve and let ${childName} start`}
      </Button>
    </form>
  );
}
