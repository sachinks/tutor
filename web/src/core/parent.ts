"use client";

import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "./api";
import type { components } from "./api-schema";
import { ME_KEY } from "./auth";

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

/** Pause (withdraw consent) or turn back on (give consent again). Both change the child's status in /me. */
export function useConsentChange(childId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (action: "withdraw" | "restore") =>
      unwrap(
        action === "withdraw"
          ? await api.POST("/api/v1/parent/children/{child_id}/consent/withdraw", { params: { path: { child_id: childId } } })
          : await api.POST("/api/v1/parent/children/{child_id}/consent/restore", { params: { path: { child_id: childId } } }),
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ME_KEY });
      void client.invalidateQueries({ queryKey: progressKey(childId) });
    },
  });
}

/** Plain words for a child's account state, for parents. */
export const CHILD_STATUS: Record<string, { label: string; tone: "success" | "warn" | "muted" }> = {
  active: { label: "Learning", tone: "success" },
  paused: { label: "Paused", tone: "warn" },
  awaiting_consent: { label: "Waiting for approval", tone: "muted" },
};
