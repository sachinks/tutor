"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { AddChildForm } from "@/components/add-child-form";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { useRequireLogin } from "@/core/auth";
import { useFacets } from "@/core/catalogue";
import { errorText } from "@/core/errors";
import { type AddChildValues, useAddChild, useCurrentConsent } from "@/core/parent";
import { useSite } from "@/core/site";

/** Add a child directly (P2, D54). Parents only; the child's account is active at once. */
export default function AddChildPage() {
  const me = useRequireLogin();
  const facets = useFacets();
  const consent = useCurrentConsent();
  const add = useAddChild();
  const site = useSite();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  if (me.isError) return <Page><Notice tone="danger">{errorText(me.error)}</Notice></Page>;
  if (facets.isError || consent.isError) {
    return <Page><Notice tone="danger">{errorText(facets.error ?? consent.error)}</Notice></Page>;
  }
  if (!me.data || !facets.data || !consent.data) return <Page><Notice>Loading…</Notice></Page>;
  if (site.data && !site.data.signup_open) {
    return (
      <Page width="narrow">
        <Notice>Adding a child isn&apos;t open on this test version.</Notice>
      </Page>
    );
  }
  if (me.data.account_type !== "parent") {
    return (
      <Page>
        <Notice>Only a parent account can add a child.</Notice>
      </Page>
    );
  }

  const version = consent.data.consent_version;
  const ownContacts = [me.data.email, me.data.mobile].filter((c): c is string => Boolean(c));

  async function submit(values: AddChildValues) {
    setError(null);
    try {
      const child = await add.mutateAsync({ values, consentVersion: version });
      router.push(`/children/${child.id}`);
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <Page width="narrow" className="space-y-6">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href="/home" className="hover:text-accent">
          Home
        </Link>{" "}
        / Add a child
      </nav>
      <header className="space-y-2">
        <h1 className="font-heading text-3xl font-semibold">Add a child</h1>
        <p className="text-fg-soft">
          Create your child&apos;s account. You give your approval here, so they can start straight away.
        </p>
      </header>
      <Card className="p-5 sm:p-8">
        <AddChildForm
          boards={facets.data.boards}
          classes={facets.data.classes}
          consentText={consent.data.consent_text}
          consentVersion={version}
          ownContacts={ownContacts}
          onSubmit={submit}
          serverError={error}
        />
      </Card>
    </Page>
  );
}
