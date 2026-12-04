"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "./api";
import type { components } from "./api-schema";
import { switchAccount } from "./auth";
import { contactFields } from "./signup";

/** Teacher applications (T1, T2, A6; D68). */

export type Application = components["schemas"]["ApplicationOut"];
export type Grant = components["schemas"]["GrantIO"];
type SignupBody = components["schemas"]["TeacherSignupIn"];

export function useTeacherSignup() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ contact, ...rest }: Omit<SignupBody, "email" | "mobile"> & { contact: string }) =>
      unwrap(await api.POST("/api/v1/auth/signup/teacher", { body: { ...rest, ...contactFields(contact) } })),
    onSuccess: (me) => switchAccount(client, me),
  });
}

export function useMyApplication(enabled = true) {
  return useQuery({
    queryKey: ["me", "application"],
    enabled,
    retry: false,
    queryFn: async () => unwrap(await api.GET("/api/v1/me/application")),
  });
}

export function useApplications(status: string) {
  return useQuery({
    queryKey: ["console", "applications", status],
    queryFn: async () => unwrap(await api.GET("/api/v1/console/applications", { params: { query: { status } } })),
  });
}

export function useDecide(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: { decision: "approve" | "reject"; note: string; grants: Grant[] }) =>
      unwrap(await api.POST("/api/v1/console/applications/{application_id}", { params: { path: { application_id: id } }, body })),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["console"], exact: false });
    },
  });
}

export const ROLE_LABEL: Record<string, string> = {
  author: "Write lessons",
  reviewer: "Review lessons",
  batch_teacher: "Teach live batches",
};
