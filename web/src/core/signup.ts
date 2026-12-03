"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, ApiError, unwrap } from "./api";
import { ME_KEY, switchAccount } from "./auth";

/** Sign-up and parent approval (D10, API_CONTRACTS §2.1–2.2). The server decides everything; these only call it. */

/** "a@b.com" goes in `email`, anything else in `mobile`; the server validates and normalises both. */
export function contactFields(contact: string): { email?: string; mobile?: string } {
  const value = contact.trim();
  return value.includes("@") ? { email: value } : { mobile: value };
}

export type StudentSignupValues = {
  full_name: string;
  contact: string;
  password: string;
  class_number: number;
  board_code: string;
  city: string;
  school_name: string;
  parent_contact: string;
};

export function useStudentSignup() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ contact, ...rest }: StudentSignupValues) =>
      unwrap(await api.POST("/api/v1/auth/signup/student", { body: { ...rest, ...contactFields(contact) } })),
    onSuccess: (me) => switchAccount(client, me), // the server logs the new student in
  });
}

export type ParentSignupValues = { full_name: string; contact: string; password: string };

export function useParentSignup() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ contact, ...rest }: ParentSignupValues) =>
      unwrap(
        await api.POST("/api/v1/auth/signup/parent", {
          body: { ...rest, ...contactFields(contact), preferred_language: "en" }, // English only for v1 (D45)
        }),
      ),
    onSuccess: (me) => switchAccount(client, me),
  });
}

/** One-time codes that prove a parent owns their mobile or email (sent automatically at sign-up). */
export function useSendCode() {
  return useMutation({
    mutationFn: async (destination: string) =>
      unwrap(await api.POST("/api/v1/auth/otp/send", { body: { destination, purpose: "verify_contact" } })),
  });
}

export function useVerifyCode() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ destination, code }: { destination: string; code: string }) =>
      unwrap(await api.POST("/api/v1/auth/otp/verify", { body: { destination, purpose: "verify_contact", code } })),
    onSuccess: (me) => client.setQueryData(ME_KEY, me),
  });
}

export function useConsentLink(token: string) {
  return useQuery({
    queryKey: ["consent-link", token],
    queryFn: async () =>
      unwrap(await api.GET("/api/v1/consent/link/{token}", { params: { path: { token } } })),
    retry: false, // 404/410 are answers, not hiccups
  });
}

export type Relationship = "mother" | "father" | "guardian" | "other";

/** Approve with the version of the text the parent read; the server refuses if it changed meanwhile (D54). */
export function useApprove(token: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ relationship, consentVersion }: { relationship: Relationship; consentVersion: string }) =>
      unwrap(
        await api.POST("/api/v1/consent/link/{token}/approve", {
          params: { path: { token } },
          body: { relationship, accept: true, consent_version: consentVersion },
        }),
      ),
    onError: (error) => {
      if (error instanceof ApiError && error.code === "consent_changed") {
        void client.invalidateQueries({ queryKey: ["consent-link", token] }); // show the new text
      }
    },
  });
}

export function useReport(token: string) {
  return useMutation({
    mutationFn: async () =>
      unwrap(await api.POST("/api/v1/consent/link/{token}/report", { params: { path: { token } } })),
  });
}

/** The waiting student's own actions: send the link again, or send it to a different parent contact. */
export function useResendApproval() {
  return useMutation({
    mutationFn: async () => unwrap(await api.POST("/api/v1/consent/requests/resend")),
  });
}

export function useChangeParentContact() {
  return useMutation({
    mutationFn: async (parent_contact: string) =>
      unwrap(await api.PATCH("/api/v1/consent/requests/parent-contact", { body: { parent_contact } })),
  });
}
