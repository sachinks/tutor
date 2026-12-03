"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "./api";
import type { components } from "./api-schema";

/** The content studio (T3–T5; D62). The server decides who may edit, review or publish; screens follow `allowed`. */

export type StudioHome = components["schemas"]["StudioHomeOut"];
export type Version = components["schemas"]["VersionOut"];
export type Section = components["schemas"]["SectionIO"];

const HOME = ["studio", "home"] as const;
const versionKey = (id: string) => ["studio", "version", id] as const;

export const STUDIO_ROLES = new Set(["author", "reviewer", "curriculum_lead", "super_admin"]);

export const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  in_review: "In review",
  changes_requested: "Changes requested",
  approved: "Approved",
  published: "Published",
  archived: "Archived",
};

export function useStudioHome() {
  return useQuery({ queryKey: HOME, queryFn: async () => unwrap(await api.GET("/api/v1/studio/home")) });
}

export function useVersion(id: string) {
  return useQuery({
    queryKey: versionKey(id),
    retry: false,
    queryFn: async () =>
      unwrap(await api.GET("/api/v1/studio/versions/{version_id}", { params: { path: { version_id: id } } })),
  });
}

function useVersionMutation<T>(fn: (body: T) => Promise<Version>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (v) => {
      client.setQueryData(versionKey(v.id), v);
      void client.invalidateQueries({ queryKey: HOME });
    },
  });
}

export function useStartDraft() {
  return useVersionMutation(async (lessonId: string) =>
    unwrap(await api.POST("/api/v1/studio/lessons/{lesson_id}/drafts", { params: { path: { lesson_id: lessonId } } })),
  );
}

export function useSaveVersion(id: string) {
  return useVersionMutation(async (body: { sections: Section[]; ai_used: boolean }) =>
    unwrap(await api.PUT("/api/v1/studio/versions/{version_id}", { params: { path: { version_id: id } }, body })),
  );
}

export function useSubmitVersion(id: string) {
  return useVersionMutation(async () =>
    unwrap(await api.POST("/api/v1/studio/versions/{version_id}/submit", { params: { path: { version_id: id } } })),
  );
}

export function useReviewVersion(id: string) {
  return useVersionMutation(
    async (body: { decision: "approve" | "request_changes"; comment: string; checklist: boolean[] }) =>
      unwrap(
        await api.POST("/api/v1/studio/versions/{version_id}/review", { params: { path: { version_id: id } }, body }),
      ),
  );
}

export function usePublishVersion(id: string) {
  return useVersionMutation(async () =>
    unwrap(await api.POST("/api/v1/studio/versions/{version_id}/publish", { params: { path: { version_id: id } } })),
  );
}

export function useAssist(id: string) {
  return useMutation({
    mutationFn: async (body: { heading: string; notes: string }) =>
      unwrap(await api.POST("/api/v1/studio/versions/{version_id}/assist", { params: { path: { version_id: id } }, body })),
  });
}
