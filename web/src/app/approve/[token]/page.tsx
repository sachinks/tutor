"use client";

import clsx from "clsx";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";

import { LoginForm, type LoginFormValues } from "@/components/login-form";
import { ApproveForm, ParentSignupForm, VerifyCodeForm } from "@/components/parent-forms";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { ApiError } from "@/core/api";
import { useLogin, useLogout, useMe } from "@/core/auth";
import { errorText } from "@/core/errors";
import { useApprove, useConsentLink, useParentSignup, useReport, useSendCode, useVerifyCode } from "@/core/signup";

type Step = "account" | "verify" | "approve";
const STEPS: { key: Step; label: string }[] = [
  { key: "account", label: "Account" },
  { key: "verify", label: "Verify" },
  { key: "approve", label: "Approve" },
];

/** The link a parent receives when their child signs up (D10). It guides them through three steps: an account
 * (new or existing), a one-time code that proves the contact is theirs, then the consent itself. The server
 * checks every step; this page only shows where the parent is and what the server said. */
export default function ApprovePage() {
  const { token } = useParams<{ token: string }>();
  const me = useMe();
  const link = useConsentLink(token);
  const login = useLogin();
  const logout = useLogout();
  const parentSignup = useParentSignup();
  const sendCode = useSendCode();
  const verify = useVerifyCode();
  const approve = useApprove(token);
  const report = useReport(token);
  const [mode, setMode] = useState<"new" | "existing">("new");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [done, setDone] = useState<"approved" | "reported" | null>(null);

  async function attempt(action: () => Promise<unknown>) {
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (e) {
      setError(errorText(e));
    }
  }

  if (done === "reported" || report.isSuccess) {
    return (
      <Shell>
        <Card className="space-y-2">
          <h1 className="font-heading text-2xl font-semibold">Request blocked</h1>
          <p className="text-fg-soft">Thank you. This request has been blocked and nothing else happens to your contact.</p>
        </Card>
      </Shell>
    );
  }
  if (link.isError) {
    const expired = link.error instanceof ApiError && link.error.status === 410;
    return (
      <Shell>
        <Card className="space-y-3">
          <h1 className="font-heading text-2xl font-semibold">{expired ? "This link can't be used any more" : "Link not found"}</h1>
          <p className="text-fg-soft">{errorText(link.error)}</p>
          <p className="text-fg-soft">
            {expired
              ? "If your child still needs your approval, ask them to send the link again from their TUTOR account."
              : "Check that you opened the whole link from the message."}
          </p>
        </Card>
      </Shell>
    );
  }
  if (!link.data || me.isPending) {
    return (
      <Shell>
        <Notice>Loading…</Notice>
      </Shell>
    );
  }

  const child = link.data.child_first_name;
  if (done === "approved") {
    return (
      <Shell>
        <Card className="space-y-3 text-center">
          <p aria-hidden className="mx-auto grid size-12 place-items-center rounded-full bg-success-soft text-2xl text-success">
            ✓
          </p>
          <h1 className="font-heading text-2xl font-semibold">{child} can start learning now</h1>
          <p className="text-fg-soft">
            Thank you. Your account shows {child}&apos;s progress, and you can pause their account there at any
            time.
          </p>
          <Link href="/home" className={buttonClass("primary", "mx-auto")}>
            See {child}&apos;s progress
          </Link>
        </Card>
      </Shell>
    );
  }

  const user = me.data ?? null;
  const isParent = user?.account_type === "parent";
  const verified = Boolean(user?.mobile_verified || user?.email_verified);
  const step: Step = !user || !isParent ? "account" : verified ? "approve" : "verify";
  const destination = user?.mobile ?? user?.email ?? "";

  return (
    <Shell>
      <div className="space-y-2">
        <h1 className="font-heading text-[26px] leading-tight font-semibold">Approve {child}&apos;s account</h1>
        <p className="text-fg-soft">
          {child} ({link.data.class_label}) signed up for TUTOR and gave your contact. Children under 18 need a
          parent&apos;s approval before they can start learning.
        </p>
      </div>

      <ol aria-label="Steps" className="flex gap-2">
        {STEPS.map((s, i) => {
          const index = STEPS.findIndex((x) => x.key === step);
          const state = i < index ? "done" : i === index ? "current" : "todo";
          return (
            <li
              key={s.key}
              aria-current={state === "current" ? "step" : undefined}
              className={clsx(
                "flex-1 rounded-lg px-2 py-2.5 text-center text-sm font-semibold",
                state === "done" && "bg-success-soft text-success",
                state === "current" && "bg-accent text-accent-fg",
                state === "todo" && "bg-subtle text-muted",
              )}
            >
              {i + 1} · {s.label}
              {state === "done" ? " ✓" : ""}
            </li>
          );
        })}
      </ol>

      {user ? (
        <p className="rounded-xl border border-border bg-surface px-4 py-3 text-sm text-fg-soft">
          Logged in as <strong className="text-fg">{user.full_name}</strong>
          {destination ? ` · ${destination}${verified ? " (verified)" : ""}` : ""}
        </p>
      ) : null}

      <Card className="space-y-4">
        {step === "account" && user && !isParent ? (
          <div className="space-y-3">
            <p className="text-fg-soft">
              You&apos;re logged in with a {user.account_type} account. Only a parent account can approve; log out
              and continue as the parent.
            </p>
            <Button variant="secondary" onClick={() => logout.mutate()} disabled={logout.isPending}>
              Log out
            </Button>
          </div>
        ) : step === "account" ? (
          <>
            <div role="tablist" aria-label="Your TUTOR account" className="flex gap-1.5 rounded-xl bg-subtle p-1">
              {(["new", "existing"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => {
                    setMode(m);
                    setError(null);
                  }}
                  className={clsx(
                    "min-h-10 flex-1 rounded-lg text-sm font-semibold",
                    mode === m ? "bg-surface text-fg shadow-sm" : "text-muted",
                  )}
                >
                  {m === "new" ? "I'm new to TUTOR" : "I have an account"}
                </button>
              ))}
            </div>
            {mode === "new" ? (
              <ParentSignupForm
                serverError={error}
                onSubmit={(values) => attempt(() => parentSignup.mutateAsync(values))}
              />
            ) : (
              <LoginForm
                serverError={error}
                onSubmit={(values: LoginFormValues) => attempt(() => login.mutateAsync(values))}
              />
            )}
          </>
        ) : step === "verify" ? (
          <VerifyCodeForm
            destination={destination}
            serverError={error}
            notice={notice}
            resending={sendCode.isPending}
            onResend={() =>
              void attempt(async () => {
                await sendCode.mutateAsync(destination);
                setNotice("A new code is on its way.");
              })
            }
            onVerify={(code) => attempt(() => verify.mutateAsync({ destination, code }))}
          />
        ) : (
          <ApproveForm
            childName={child}
            consentText={link.data.consent_text}
            consentVersion={link.data.consent_version}
            serverError={error}
            onApprove={(relationship) =>
              attempt(async () => {
                await approve.mutateAsync({ relationship, consentVersion: link.data.consent_version });
                setDone("approved");
              })
            }
          />
        )}
      </Card>

      <section aria-label="Not expected" className="space-y-2 rounded-xl border border-border bg-surface p-4">
        <p className="font-semibold">Don&apos;t know {child}, or didn&apos;t expect this?</p>
        <p className="text-sm text-fg-soft">Tell us and we&apos;ll block this request. Nothing else happens to your contact.</p>
        {report.isError ? <Notice tone="danger">{errorText(report.error)}</Notice> : null}
        <Button
          variant="secondary"
          className="border-danger text-danger hover:border-danger hover:text-danger"
          onClick={() => report.mutate(undefined, { onSuccess: () => setDone("reported") })}
          disabled={report.isPending}
        >
          Report this request
        </Button>
      </section>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <Page width="narrow" className="space-y-5 py-8">{children}</Page>;
}
