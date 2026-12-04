"use client";

import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, ApiError, unwrap } from "./api";
import type { components } from "./api-schema";
import { ME_KEY } from "./auth";
import { contactFields, type Relationship } from "./signup";

/** The parent dashboard (journeys P3, P6, P8; D53). The children come with /me; everything else is per child. */

export type Child = components["schemas"]["ChildOut"];
export type ChildProgress = components["schemas"]["ChildProgressOut"];

const progressKey = (childId: string) => ["parent", "child", childId, "progress"] as const;

async function fetchProgress(childId: string) {
  return unwrap(
    await api.GET("/api/v1/parent/children/{child_id}/progress", { params: { path: { child_id: childId } } }),
  );
}

/** One child's progress and results. Never tutor chat text (D40). Anyone but the child's guardian gets 404. */
export function useChildProgress(childId: string) {
  return useQuery({ queryKey: progressKey(childId), queryFn: () => fetchProgress(childId), retry: false });
}

/** Progress for every child on the dashboard, fetched side by side. */
export function useChildrenProgress(children: Child[]) {
  return useQueries({
    queries: children.map((child) => ({ queryKey: progressKey(child.id), queryFn: () => fetchProgress(child.id) })),
  });
}

export const CONSENT_KEY = ["consent", "current"] as const;

/** The consent text in force, to read before adding a child or turning an account back on (D54). */
export function useCurrentConsent(enabled = true) {
  return useQuery({
    queryKey: CONSENT_KEY,
    enabled,
    queryFn: async () => unwrap(await api.GET("/api/v1/consent/current")),
  });
}

/** After "consent_changed" (409) the parent must read the new text: fetch it again. */
export function isConsentChanged(error: unknown): boolean {
  return error instanceof ApiError && error.code === "consent_changed";
}

/**
 * Pause (withdraw consent) or turn back on. Turning back on is consent again, so it carries the version of the text
 * the parent just read and ticked (D54). Both change the child's status in /me.
 */
export function useConsentChange(childId: string) {
  const client = useQueryClient();
  const path = { params: { path: { child_id: childId } } };
  return useMutation({
    mutationFn: async (change: { action: "withdraw" } | { action: "restore"; consentVersion: string }) =>
      unwrap(
        change.action === "withdraw"
          ? await api.POST("/api/v1/parent/children/{child_id}/consent/withdraw", path)
          : await api.POST("/api/v1/parent/children/{child_id}/consent/restore", {
              ...path,
              body: { accept: true, consent_version: change.consentVersion },
            }),
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ME_KEY });
      void client.invalidateQueries({ queryKey: progressKey(childId) });
    },
    onError: (error) => {
      if (isConsentChanged(error)) void client.invalidateQueries({ queryKey: CONSENT_KEY });
    },
  });
}

export type AddChildValues = {
  full_name: string;
  contact: string;
  password: string;
  class_number: number;
  board_code: string;
  city: string;
  school_name: string;
  relationship: Relationship;
};

/** Add a child directly (P2): their account, active at once, with the parent's consent to the text they read. */
export function useAddChild() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ values, consentVersion }: { values: AddChildValues; consentVersion: string }) => {
      const { contact, ...rest } = values;
      return unwrap(
        await api.POST("/api/v1/parent/children", {
          body: { ...rest, ...contactFields(contact), accept: true, consent_version: consentVersion },
        }),
      );
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ME_KEY }),
    onError: (error) => {
      if (isConsentChanged(error)) void client.invalidateQueries({ queryKey: CONSENT_KEY });
    },
  });
}

/** Plain words for a child's account state, for parents. */
export const CHILD_STATUS: Record<string, { label: string; tone: "success" | "warn" | "muted" }> = {
  active: { label: "Learning", tone: "success" },
  paused: { label: "Paused", tone: "warn" },
  awaiting_consent: { label: "Waiting for approval", tone: "muted" },
};

export type ChildTutor = components["schemas"]["ChildTutorOut"];

/** What the child asked the tutor about, and in full only chats with a serious safety flag (D13, D64). */
export function useChildTutor(childId: string, enabled = true) {
  return useQuery({
    queryKey: ["parent", "child", childId, "tutor"],
    enabled,
    retry: false,
    queryFn: async () =>
      unwrap(await api.GET("/api/v1/parent/children/{child_id}/tutor", { params: { path: { child_id: childId } } })),
  });
}

export type ParentAlert = components["schemas"]["ParentAlertOut"];

/** What needs the parent now, across all children, most serious first (P3, D65). */
export function useParentAlerts(enabled = true) {
  return useQuery({
    queryKey: ["parent", "alerts"],
    enabled,
    queryFn: async () => unwrap(await api.GET("/api/v1/parent/alerts")),
  });
}

export type WeeklyReport = components["schemas"]["WeeklyReportOut"];

/** The weekly note about one child, written from the last 7 days' facts (P7, D66). */
export function useChildReport(childId: string, enabled = true) {
  return useQuery({
    queryKey: ["parent", "child", childId, "report"],
    enabled,
    retry: false,
    staleTime: 10 * 60_000,
    queryFn: async () =>
      unwrap(await api.GET("/api/v1/parent/children/{child_id}/report", { params: { path: { child_id: childId } } })),
  });
}

/** Download everything TUTOR holds about a child as a JSON file (P8, D69). */
export async function downloadChildData(childId: string, name: string) {
  const result = await api.GET("/api/v1/parent/children/{child_id}/export", {
    params: { path: { child_id: childId } },
    parseAs: "blob",
  });
  if (result.error || !result.data) throw new ApiError(0, "export_failed", "The download didn't work. Try again.");
  const url = URL.createObjectURL(result.data as Blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `tutor-data-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function useDeleteChild(childId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: { confirm: string; now: boolean }) =>
      unwrap(await api.POST("/api/v1/parent/children/{child_id}/delete", { params: { path: { child_id: childId } }, body })),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ME_KEY });
      void client.invalidateQueries({ queryKey: ["parent"], exact: false });
    },
  });
}
