"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { LoginForm, type LoginFormValues } from "@/components/login-form";
import { Card } from "@/components/ui/card";
import { ApiError } from "@/core/api";
import { useLogin, useMe } from "@/core/auth";

export default function LoginPage() {
  const router = useRouter();
  const me = useMe();
  const login = useLogin();
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (me.data) router.replace("/home");
  }, [me.data, router]);

  async function submit(values: LoginFormValues) {
    setServerError(null);
    try {
      await login.mutateAsync(values);
      router.replace("/home");
    } catch (error) {
      setServerError(error instanceof ApiError ? error.message : "Can't reach TUTOR right now. Please try again.");
    }
  }

  return (
    <div className="mx-auto max-w-sm space-y-6 py-8">
      <h1 className="font-mono text-2xl font-semibold">
        <span className="text-accent">$</span> login
      </h1>
      <Card>
        <LoginForm onSubmit={submit} serverError={serverError} />
      </Card>
    </div>
  );
}
