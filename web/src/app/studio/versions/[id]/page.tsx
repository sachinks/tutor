"use client";

import Link from "next/link";
import { use } from "react";

import { VersionEditor } from "@/components/version-editor";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { useRequireLogin } from "@/core/auth";
import { errorText } from "@/core/errors";
import { useVersion } from "@/core/studio";

export default function VersionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const me = useRequireLogin();
  const version = useVersion(id);

  if (me.isError || version.isError)
    return <Page><Notice tone="danger">{errorText(me.error ?? version.error)}</Notice></Page>;
  if (!version.data) return <Page><Notice>Loading…</Notice></Page>;
  return (
    <Page className="space-y-6">
      <Link href="/studio" className="text-sm font-semibold text-accent hover:text-accent-hover">
        ← Studio
      </Link>
      {/* keyed so a fresh server copy (after save / review) resets the local edits */}
      <VersionEditor key={`${version.data.id}-${version.data.status}`} version={version.data} />
    </Page>
  );
}
