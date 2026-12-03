"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { StudentSignupForm, type StudentSignupFormValues } from "@/components/student-signup-form";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { useMe } from "@/core/auth";
import { errorText } from "@/core/errors";
import { useFacets } from "@/core/catalogue";
import { useStudentSignup } from "@/core/signup";
import { useSite } from "@/core/site";

export default function SignupPage() {
  const router = useRouter();
  const me = useMe();
  const facets = useFacets();
  const signup = useStudentSignup();
  const site = useSite();
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (me.data) router.replace("/home");
  }, [me.data, router]);

  async function submit(values: StudentSignupFormValues) {
    setServerError(null);
    try {
      await signup.mutateAsync(values);
      router.replace("/home");
    } catch (error) {
      setServerError(errorText(error));
    }
  }

  return (
    <Page className="max-w-xl space-y-6 py-10">
      <div className="space-y-1">
        <h1 className="font-heading text-3xl font-semibold">Create your student account</h1>
        <p className="text-fg-soft">
          Already have one?{" "}
          <Link href="/login" className="font-semibold text-accent hover:text-accent-hover">
            Log in
          </Link>
        </p>
      </div>
      <Card>
        {site.data && !site.data.signup_open ? (
          <Notice>
            Sign-up isn&apos;t open on this test version. Log in with one of the demo accounts you were given.
          </Notice>
        ) : facets.isError ? (
          <Notice tone="danger">{errorText(facets.error)}</Notice>
        ) : !facets.data ? (
          <Notice>Loading…</Notice>
        ) : (
          <StudentSignupForm
            boards={facets.data.boards}
            classes={facets.data.classes}
            onSubmit={submit}
            serverError={serverError}
          />
        )}
      </Card>
      <p className="text-sm text-muted">
        Parents: open the approval link your child&apos;s account sent you; you can create your account there.
      </p>
    </Page>
  );
}
