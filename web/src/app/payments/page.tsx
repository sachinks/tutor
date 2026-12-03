"use client";

import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { useRequireLogin } from "@/core/auth";
import { METHOD_LABEL, usePayments } from "@/core/commerce";
import { errorText } from "@/core/errors";
import { formatDate, formatRupees } from "@/core/format";

/** The parent's payments with receipts (P5). */
export default function PaymentsPage() {
  const me = useRequireLogin();
  const payments = usePayments();

  if (me.isError || payments.isError) {
    return <Page><Notice tone="danger">{errorText(me.error ?? payments.error)}</Notice></Page>;
  }
  if (!payments.data) return <Page><Notice>Loading…</Notice></Page>;

  return (
    <Page className="space-y-6">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href="/home" className="hover:text-accent">
          Home
        </Link>{" "}
        / Payments
      </nav>
      <h1 className="font-heading text-3xl font-semibold">Payments</h1>
      {payments.data.length === 0 ? (
        <Card>
          <p className="text-fg-soft">No payments yet. When your child asks to unlock a course, it shows on your home.</p>
        </Card>
      ) : (
        <ul className="space-y-3">
          {payments.data.map((p) => (
            <li key={p.id}>
              <Link
                href={`/payments/${p.id}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-5 transition hover:border-accent"
              >
                <span className="min-w-0 space-y-1">
                  <span className="block font-semibold">{p.title}</span>
                  <span className="block text-sm text-muted">
                    {p.child_name} · {formatDate(p.paid_at)} · {METHOD_LABEL[p.method] ?? p.method} · {p.number}
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  {p.status === "refunded" ? <Badge tone="warn">Refunded</Badge> : <Badge tone="success">Paid</Badge>}
                  <span className="font-heading text-lg font-semibold">{formatRupees(p.amount_paise)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
