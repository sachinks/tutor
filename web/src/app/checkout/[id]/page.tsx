"use client";

import clsx from "clsx";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";

import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { useRequireLogin } from "@/core/auth";
import { type Order, type PayMethod, useParentRequests, usePayDemo } from "@/core/commerce";
import { errorText } from "@/core/errors";
import { formatRupees } from "@/core/format";

const METHODS: { value: PayMethod; label: string; hint: string }[] = [
  { value: "upi", label: "UPI", hint: "Any UPI app: GPay, PhonePe, Paytm, BHIM" },
  { value: "card", label: "Debit or credit card", hint: "Visa, Mastercard, RuPay" },
  { value: "netbanking", label: "Netbanking", hint: "All major Indian banks" },
];

/** The parent's checkout for one request (P4). Demo only until Razorpay (D58): no money moves, and it says so. */
export default function CheckoutPage() {
  const { id } = useParams<{ id: string }>();
  const me = useRequireLogin();
  const requests = useParentRequests(Boolean(me.data));
  const [key] = useState(() => crypto.randomUUID()); // one per visit: a retry or double tap can't pay twice
  const pay = usePayDemo(id, key);
  const [method, setMethod] = useState<PayMethod>("upi");
  const [paid, setPaid] = useState<Order | null>(null);

  const request = requests.data?.find((r) => r.id === id);
  if (me.isError || requests.isError) {
    return <Page width="narrow"><Notice tone="danger">{errorText(me.error ?? requests.error)}</Notice></Page>;
  }
  if (!me.data || !requests.data) return <Page width="narrow"><Notice>Loading…</Notice></Page>;
  const child = request?.child_name.split(" ")[0] ?? "";

  if (paid) {
    return (
      <Page width="narrow" className="py-12">
        <Card className="space-y-5 p-8 text-center">
          <div aria-hidden className="mx-auto grid size-16 place-items-center rounded-full bg-success-soft text-3xl text-success">
            ✓
          </div>
          <div className="space-y-2">
            <h1 className="font-heading text-2xl font-semibold">Payment successful</h1>
            <p className="text-fg-soft">
              {child} can open every chapter of {paid.title} now, with quizzes and the AI tutor.
            </p>
            <p className="text-sm text-muted">
              {formatRupees(paid.amount_paise)} · Receipt {paid.number}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href={`/payments/${paid.id}`} className={buttonClass("secondary")}>
              View receipt
            </Link>
            <Link href="/home" className={buttonClass("primary")}>
              Back to home
            </Link>
          </div>
        </Card>
      </Page>
    );
  }

  if (!request || request.status !== "pending") {
    return (
      <Page width="narrow" className="space-y-4">
        <Notice>{request ? "This request was already answered." : "Request not found."}</Notice>
        <Link href="/home" className="font-semibold text-accent hover:text-accent-hover">
          ← Home
        </Link>
      </Page>
    );
  }

  return (
    <Page className="space-y-6">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href="/home" className="hover:text-accent">
          Home
        </Link>{" "}
        / Checkout
      </nav>
      <h1 className="font-heading text-3xl font-semibold">Checkout</h1>
      <p role="note" className="rounded-lg bg-warn-soft px-4 py-2 text-sm text-warn">
        Demo checkout: no money moves. Real payments (UPI, cards, netbanking) come with the payment partner.
      </p>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <Card className="space-y-4 p-6">
          <h2 className="font-heading text-lg font-semibold">How would you like to pay?</h2>
          <div role="radiogroup" aria-label="Payment method" className="space-y-3">
            {METHODS.map((m) => (
              <label
                key={m.value}
                className={clsx(
                  "flex cursor-pointer items-center gap-4 rounded-xl border p-4 transition",
                  method === m.value ? "border-accent bg-accent-soft" : "border-border hover:border-accent",
                )}
              >
                <input
                  type="radio"
                  name="method"
                  value={m.value}
                  checked={method === m.value}
                  onChange={() => setMethod(m.value)}
                  className="size-5 accent-[var(--accent)]"
                />
                <span>
                  <span className="block font-semibold">{m.label}</span>
                  <span className="text-sm text-muted">{m.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </Card>

        <Card className="h-fit space-y-4 p-6">
          <h2 className="font-heading text-lg font-semibold">Order summary</h2>
          <dl className="space-y-2 text-[15px]">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">For</dt>
              <dd className="font-semibold">{request.child_name}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Course</dt>
              <dd className="text-right font-semibold">{request.title}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Includes</dt>
              <dd className="text-right">Every chapter, quizzes, AI tutor</dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-border pt-3 text-lg">
              <dt className="font-semibold">Total</dt>
              <dd className="font-heading font-semibold">{formatRupees(request.price_paise)}</dd>
            </div>
          </dl>
          <Button
            className="min-h-12 w-full"
            disabled={pay.isPending}
            onClick={() =>
              pay.mutate(method, {
                onSuccess: (order) => setPaid(order),
              })
            }
          >
            {pay.isPending ? "Processing…" : `Pay ${formatRupees(request.price_paise)}`}
          </Button>
          {pay.isError ? (
            <p role="alert" className="text-sm text-danger">
              {errorText(pay.error)}
            </p>
          ) : null}
          <p className="text-xs text-muted">Access starts as soon as the payment is confirmed.</p>
        </Card>
      </div>
    </Page>
  );
}
