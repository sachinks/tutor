"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { LoginForm, type LoginFormValues } from "@/components/login-form";
import { Card } from "@/components/ui/card";
import { Page } from "@/components/ui/page";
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
    <Page width="narrow" className="space-y-6 py-12">
      <div className="space-y-1">
        <h1 className="font-heading text-3xl font-semibold">Log in</h1>
        <p className="text-fg-soft">
          Welcome back. New to TUTOR?{" "}
          <Link href="/signup" className="font-semibold text-accent hover:text-accent-hover">
            Create a student account
          </Link>
        </p>
      </div>
      <Card>
        <LoginForm onSubmit={submit} serverError={serverError} />
      </Card>
    </Page>
  );
}
