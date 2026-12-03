"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { ConsentTerms } from "@/components/consent-terms";
import { RELATIONSHIPS } from "@/components/parent-forms";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import type { AddChildValues } from "@/core/parent";

const schema = z.object({
  full_name: z.string().trim().min(1, "Enter your child's name.").max(150),
  contact: z.string().trim().min(1, "Enter your child's email or mobile number."),
  password: z.string().min(8, "Use at least 8 characters.").max(128),
  class_number: z.coerce.number().int().min(1, "Choose their class."),
  board_code: z.string().min(1, "Choose their board."),
  city: z.string().trim().min(1, "Enter their city.").max(80),
  school_name: z.string().trim().max(150),
  relationship: z.enum(["mother", "father", "guardian", "other"]),
  agree: z.boolean().refine((v) => v, "Tick the box to agree to the terms."),
});

type Values = z.infer<typeof schema>;

type Props = {
  boards: { code: string; name: string }[];
  classes: { number: number; label: string }[];
  consentText: string;
  consentVersion: string;
  ownContacts: string[]; // the parent's own email and mobile: the child needs their own (C8)
  onSubmit: (values: AddChildValues) => Promise<void>;
  serverError?: string | null;
};

/** A parent creates their child's account (P2). Consent is given here, under the text shown, so it starts active. */
export function AddChildForm({ boards, classes, consentText, consentVersion, ownContacts, onSubmit, serverError }: Props) {
  const own = ownContacts.map((c) => c.toLowerCase().replace(/^\+91/, ""));
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof schema>, unknown, Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      full_name: "",
      contact: "",
      password: "",
      class_number: 0,
      board_code: "",
      city: "",
      school_name: "",
      relationship: "mother",
      agree: false,
    },
  });

  // New terms (the server answered 409 consent_changed): the details stay, the tick must be given again.
  useEffect(() => setValue("agree", false), [consentVersion, setValue]);

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={handleSubmit(async (data) => {
        const values: AddChildValues = {
          full_name: data.full_name,
          contact: data.contact,
          password: data.password,
          class_number: data.class_number,
          board_code: data.board_code,
          city: data.city,
          school_name: data.school_name,
          relationship: data.relationship,
        }; // everything but the tick, which the page sends as accept + the version shown
        if (own.includes(values.contact.toLowerCase().replace(/^\+91/, ""))) {
          setError("contact", { message: "Use your child's own email or mobile, not yours." });
          return;
        }
        await onSubmit(values);
      })}
    >
      <fieldset className="space-y-4">
        <legend className="mb-1 font-heading text-lg font-semibold">Your child</legend>
        <Field label="Child's name" autoComplete="off" error={errors.full_name?.message} {...register("full_name")} />
        <Field
          label="Child's email or mobile"
          autoComplete="off"
          hint="Your child logs in with this. It must be theirs, not yours."
          error={errors.contact?.message}
          {...register("contact")}
        />
        <Field
          label="Password for your child"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters. Share it with your child."
          error={errors.password?.message}
          {...register("password")}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Class" error={errors.class_number?.message} {...register("class_number")}>
            <option value={0}>Choose…</option>
            {classes.map((c) => (
              <option key={c.number} value={c.number}>
                {c.label}
              </option>
            ))}
          </Select>
          <Select label="Board" error={errors.board_code?.message} {...register("board_code")}>
            <option value="">Choose…</option>
            {boards.map((b) => (
              <option key={b.code} value={b.code}>
                {b.name}
              </option>
            ))}
          </Select>
        </div>
        <Field label="City" autoComplete="address-level2" error={errors.city?.message} {...register("city")} />
        <Field label="School (optional)" error={errors.school_name?.message} {...register("school_name")} />
        <Select label="You are their" error={errors.relationship?.message} {...register("relationship")}>
          {RELATIONSHIPS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </Select>
      </fieldset>

      <ConsentTerms text={consentText} version={consentVersion} />
      <div className="space-y-1">
        <label className="flex cursor-pointer items-start gap-3 text-[15px] leading-relaxed">
          <input
            type="checkbox"
            aria-invalid={errors.agree ? true : undefined}
            className="mt-1 size-5 shrink-0 accent-[var(--accent)]"
            {...register("agree")}
          />
          <span>I am this child&apos;s parent or guardian and I agree to the terms above.</span>
        </label>
        {errors.agree ? <p className="text-sm text-danger">{errors.agree.message}</p> : null}
      </div>

      {serverError ? (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {serverError}
        </p>
      ) : null}
      <Button type="submit" className="min-h-12 w-full" disabled={isSubmitting}>
        {isSubmitting ? "Adding…" : "Add child"}
      </Button>
    </form>
  );
}
