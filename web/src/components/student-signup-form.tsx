"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";

const schema = z
  .object({
    full_name: z.string().trim().min(1, "Enter your name.").max(150),
    contact: z.string().trim().min(1, "Enter your email or mobile number."),
    password: z.string().min(8, "Use at least 8 characters.").max(128),
    class_number: z.coerce.number().int().min(1, "Choose your class."),
    board_code: z.string().min(1, "Choose your board."),
    city: z.string().trim().min(1, "Enter your city.").max(80),
    school_name: z.string().trim().max(150),
    parent_contact: z.string().trim().min(1, "Enter your parent's mobile number or email."),
  })
  .refine((v) => v.parent_contact.toLowerCase() !== v.contact.toLowerCase(), {
    path: ["parent_contact"],
    message: "Enter your parent's contact, not your own.",
  });

export type StudentSignupFormValues = z.infer<typeof schema>;

type Props = {
  boards: { code: string; name: string }[];
  classes: { number: number; label: string }[];
  onSubmit: (values: StudentSignupFormValues) => Promise<void>;
  serverError?: string | null;
};

/** A student's sign-up (D10): their own details, then the parent who must approve before they can start. */
export function StudentSignupForm({ boards, classes, onSubmit, serverError }: Props) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof schema>, unknown, StudentSignupFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      full_name: "",
      contact: "",
      password: "",
      class_number: 0,
      board_code: "",
      city: "",
      school_name: "",
      parent_contact: "",
    },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      <fieldset className="space-y-4">
        <legend className="mb-1 font-heading text-lg font-semibold">About you</legend>
        <Field label="Your name" autoComplete="name" error={errors.full_name?.message} {...register("full_name")} />
        <Field
          label="Your email or mobile"
          autoComplete="username"
          hint="You'll log in with this."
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
      </fieldset>

      <fieldset className="space-y-3 rounded-xl bg-accent-soft p-4">
        <legend className="sr-only">Your parent</legend>
        <p className="font-heading font-semibold">Your parent or guardian</p>
        <p className="text-sm text-fg-soft">
          Students under 18 need a parent&apos;s approval before they can start. We&apos;ll send them a link to approve
          your account.
        </p>
        <Field
          label="Parent's mobile or email"
          inputMode="email"
          error={errors.parent_contact?.message}
          {...register("parent_contact")}
        />
      </fieldset>

      {serverError ? (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {serverError}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? "Creating your account…" : "Create account"}
      </Button>
    </form>
  );
}
