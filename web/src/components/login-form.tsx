"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";

const schema = z.object({
  identifier: z.string().trim().min(1, "Enter your email or mobile number."),
  password: z.string().min(1, "Enter your password."),
});

export type LoginFormValues = z.infer<typeof schema>;

type Props = {
  onSubmit: (values: LoginFormValues) => Promise<void>;
  /** A message from the server, e.g. wrong password or a locked account. */
  serverError?: string | null;
};

export function LoginForm({ onSubmit, serverError }: Props) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({ resolver: zodResolver(schema), defaultValues: { identifier: "", password: "" } });

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <Field
        label="Email or mobile"
        autoComplete="username"
        inputMode="email"
        error={errors.identifier?.message}
        {...register("identifier")}
      />
      <Field
        label="Password"
        type="password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...register("password")}
      />
      {serverError ? (
        <p role="alert" className="rounded-md border border-danger/50 px-3 py-2 text-sm text-danger">
          {serverError}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? "logging in…" : "log in"}
      </Button>
    </form>
  );
}
