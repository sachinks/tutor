"use client";

import clsx from "clsx";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { ROLE_LABEL, useTeacherSignup } from "@/core/applications";
import { useFacets } from "@/core/catalogue";
import { errorText } from "@/core/errors";
import { useSite } from "@/core/site";

const CLASSES = [6, 7, 8, 9, 10, 11, 12];
const area =
  "w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-base text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft";

function Chip({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={onClick}
      className={clsx(
        "rounded-full border px-3 py-1.5 text-sm font-semibold transition",
        on ? "border-accent bg-accent text-accent-fg" : "border-border text-fg-soft hover:border-accent",
      )}
    >
      {label}
    </button>
  );
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
}

/** Apply to teach (T1, D68): an account and an application in one step; operations review it. */
export default function TeachWithUsPage() {
  const facets = useFacets();
  const site = useSite();
  const signup = useTeacherSignup();
  const router = useRouter();
  const [subjects, setSubjects] = useState<string[]>([]);
  const [classes, setClasses] = useState<number[]>([]);
  const [roles, setRoles] = useState<("author" | "batch_teacher")[]>(["author"]);
  const [mode, setMode] = useState<"online" | "centre" | "both">("online");
  const [form, setForm] = useState({
    full_name: "",
    contact: "",
    password: "",
    city: "",
    qualifications: "",
    experience: "",
    sample: "",
  });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const allSubjects = (facets.data?.disciplines ?? []).flatMap((d) => d.subjects);
  const ready =
    subjects.length && classes.length && roles.length && Object.values(form).every((v) => v.trim().length > 0);
  const closed = site.data && !site.data.signup_open;

  return (
    <Page className="max-w-3xl space-y-6">
      <header className="space-y-2">
        <p className="text-sm font-semibold tracking-wider text-accent uppercase">Teach with TUTOR</p>
        <h1 className="font-heading text-3xl font-semibold">Write lessons or teach live batches</h1>
        <p className="text-fg-soft">
          Authors write chapters with AI help and a reviewer checks every word. Batch teachers run small live classes
          online or at a centre in Kolkata. Tell us what you teach; our team replies within a week.
        </p>
      </header>

      {closed ? (
        <Notice>Applications open with the full launch. This test version has made-up teachers only.</Notice>
      ) : null}

      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          signup.mutate(
            { ...form, subjects, class_numbers: classes, roles, mode, boards: [] },
            { onSuccess: () => router.push("/home") },
          );
        }}
      >
        <Card className="space-y-4">
          <h2 className="font-heading text-lg font-semibold">About you</h2>
          <Field label="Full name" value={form.full_name} onChange={set("full_name")} autoComplete="name" />
          <Field label="Email or mobile" value={form.contact} onChange={set("contact")} autoComplete="username" />
          <Field label="Password" type="password" value={form.password} onChange={set("password")} autoComplete="new-password" />
          <Field label="City" value={form.city} onChange={set("city")} />
        </Card>

        <Card className="space-y-4">
          <h2 className="font-heading text-lg font-semibold">What you teach</h2>
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-fg-soft">Subjects</legend>
            <div className="flex flex-wrap gap-2">
              {allSubjects.map((s) => (
                <Chip key={s.slug} on={subjects.includes(s.slug)} label={s.name} onClick={() => setSubjects((x) => toggle(x, s.slug))} />
              ))}
            </div>
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-fg-soft">Classes</legend>
            <div className="flex flex-wrap gap-2">
              {CLASSES.map((c) => (
                <Chip key={c} on={classes.includes(c)} label={`Class ${c}`} onClick={() => setClasses((x) => toggle(x, c))} />
              ))}
            </div>
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-fg-soft">I&apos;d like to</legend>
            <div className="flex flex-wrap gap-2">
              {(["author", "batch_teacher"] as const).map((r) => (
                <Chip key={r} on={roles.includes(r)} label={ROLE_LABEL[r] ?? r} onClick={() => setRoles((x) => toggle(x, r))} />
              ))}
            </div>
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-fg-soft">Where</legend>
            <div role="radiogroup" className="flex flex-wrap gap-2">
              {(["online", "centre", "both"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={mode === m}
                  onClick={() => setMode(m)}
                  className={clsx(
                    "rounded-full border px-3 py-1.5 text-sm font-semibold",
                    mode === m ? "border-accent bg-accent text-accent-fg" : "border-border text-fg-soft",
                  )}
                >
                  {m === "online" ? "Online" : m === "centre" ? "At a Kolkata centre" : "Both"}
                </button>
              ))}
            </div>
          </fieldset>
        </Card>

        <Card className="space-y-4">
          <h2 className="font-heading text-lg font-semibold">Your experience</h2>
          {(
            [
              ["qualifications", "Qualifications", "Degrees, B.Ed., CTET…"],
              ["experience", "Teaching experience", "Where, which classes, for how long"],
              ["sample", "Explain one idea to a student", "A few sentences, as you would say it in class"],
            ] as const
          ).map(([key, label, hint]) => (
            <div key={key} className="space-y-1.5">
              <label htmlFor={`app-${key}`} className="block text-sm font-semibold text-fg-soft">
                {label}
              </label>
              <textarea id={`app-${key}`} className={clsx(area, "min-h-24")} placeholder={hint} value={form[key]} onChange={set(key)} />
            </div>
          ))}
        </Card>

        {signup.isError ? <Notice tone="danger">{errorText(signup.error)}</Notice> : null}
        <Button type="submit" disabled={!ready || signup.isPending || !!closed}>
          {signup.isPending ? "Sending…" : "Send my application"}
        </Button>
      </form>
    </Page>
  );
}
