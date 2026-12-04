"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "./api";
import type { components } from "./api-schema";

/** Enrolment requests and the demo checkout (S7, P4, P5; D58). Every rule is on the server. */

export type EnrolmentRequest = components["schemas"]["EnrolmentRequestOut"];
export type Order = components["schemas"]["OrderOut"];
export type PayMethod = "upi" | "card" | "netbanking";

const MY_REQUESTS = ["student", "enrolment-requests"] as const;
const PARENT_REQUESTS = ["parent", "requests"] as const;
const PAYMENTS = ["parent", "payments"] as const;

export function useMyRequests(enabled: boolean) {
  return useQuery({
    queryKey: MY_REQUESTS,
    enabled,
    queryFn: async () => unwrap(await api.GET("/api/v1/student/enrolment-requests")),
  });
}

export function useAskToUnlock() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (product: { product_type: "course" | "programme" | "batch"; product_id: string }) =>
      unwrap(await api.POST("/api/v1/enrolment-requests", { body: product })),
    onSuccess: () => void client.invalidateQueries({ queryKey: MY_REQUESTS }),
  });
}

export function useParentRequests(enabled = true) {
  return useQuery({
    queryKey: PARENT_REQUESTS,
    enabled,
    queryFn: async () => unwrap(await api.GET("/api/v1/parent/requests")),
  });
}

export function useDecline() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (requestId: string) =>
      unwrap(await api.POST("/api/v1/parent/requests/{request_id}/decline", { params: { path: { request_id: requestId } } })),
    onSuccess: () => void client.invalidateQueries({ queryKey: PARENT_REQUESTS }),
  });
}

/** The demo checkout. One idempotency key per checkout screen, so a retry or double tap never pays twice. */
export function usePayDemo(requestId: string, idempotencyKey: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (method: PayMethod) =>
      unwrap(
        await api.POST("/api/v1/parent/requests/{request_id}/pay-demo", {
          params: { path: { request_id: requestId }, header: { "Idempotency-Key": idempotencyKey } },
          body: { method },
        }),
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: PARENT_REQUESTS });
      void client.invalidateQueries({ queryKey: PAYMENTS });
      void client.invalidateQueries({ queryKey: ["parent", "child"] }); // the child's courses change
    },
  });
}

export function usePayments() {
  return useQuery({ queryKey: PAYMENTS, queryFn: async () => unwrap(await api.GET("/api/v1/parent/payments")) });
}

export function usePayment(orderId: string) {
  return useQuery({
    queryKey: [...PAYMENTS, orderId],
    retry: false,
    queryFn: async () =>
      unwrap(await api.GET("/api/v1/parent/payments/{order_id}", { params: { path: { order_id: orderId } } })),
  });
}

export const METHOD_LABEL: Record<string, string> = { upi: "UPI", card: "Card", netbanking: "Netbanking" };
