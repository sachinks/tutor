"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { useRequireLogin } from "@/core/auth";
import { METHOD_LABEL, usePayment } from "@/core/commerce";
import { errorText } from "@/core/errors";
import { formatDate, formatRupees } from "@/core/format";

/** One receipt (P5), printable. A demo payment says so on the receipt itself. */
export default function ReceiptPage() {
  const { id } = useParams<{ id: string }>();
  const me = useRequireLogin();
  const payment = usePayment(id);

  if (payment.isError) return <Page width="narrow"><Notice tone="danger">{errorText(payment.error)}</Notice></Page>;
  if (!me.data || !payment.data) return <Page width="narrow"><Notice>Loading…</Notice></Page>;
  const p = payment.data;
  const rows: [string, string][] = [
    ["Receipt number", p.number],
    ["Date", formatDate(p.paid_at)],
    ["Paid by", me.data.full_name],
    ["For", p.child_name],
    ["Course", p.title],
    ["Method", METHOD_LABEL[p.method] ?? p.method],
    ["Status", p.status === "refunded" && p.refunded_at ? `Refunded on ${formatDate(p.refunded_at)}` : "Paid"],
  ];

  return (
    <Page width="narrow" className="space-y-4">
      <nav aria-label="Breadcrumb" className="text-sm text-muted print:hidden">
        <Link href="/payments" className="hover:text-accent">
          Payments
        </Link>{" "}
        / {p.number}
      </nav>
      <Card className="space-y-6 p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-heading text-xl font-semibold">tutor</p>
            <h1 className="font-heading text-2xl font-semibold">Receipt</h1>
          </div>
          <p className="font-heading text-2xl font-semibold">{formatRupees(p.amount_paise)}</p>
        </div>
        <dl className="divide-y divide-border">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted">{label}</dt>
              <dd className="text-right font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        {p.provider === "demo" ? (
          <p className="rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">
            Demo payment: no money was charged. This receipt is for the test version only.
          </p>
        ) : null}
      </Card>
      <Button variant="secondary" className="print:hidden" onClick={() => window.print()}>
        Print or save as PDF
      </Button>
    </Page>
  );
}
