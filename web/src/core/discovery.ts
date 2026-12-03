"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "./api";
import type { components } from "./api-schema";

/** The exploratory test (S3, D60). Scoring is on the server; the browser never knows what an option means. */

export type ExploratoryResult = components["schemas"]["ResultOut"];
const SAVED = ["student", "exploratory"] as const;

export function useExploratory() {
  return useQuery({
    queryKey: ["exploratory"],
    staleTime: 60 * 60 * 1000,
    queryFn: async () => unwrap(await api.GET("/api/v1/exploratory")),
  });
}

export function useScore() {
  return useMutation({
    mutationFn: async (body: { answers: Record<string, string>; class_number?: number }) =>
      unwrap(await api.POST("/api/v1/exploratory/score", { body })),
  });
}

export function useSaveResult() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (answers: Record<string, string>) =>
      unwrap(await api.POST("/api/v1/exploratory/results", { body: { answers } })),
    onSuccess: (saved) => client.setQueryData(SAVED, saved),
  });
}

/** The student's saved result, or null (204) if they never saved one. */
export function useSavedResult(enabled: boolean) {
  return useQuery({
    queryKey: SAVED,
    enabled,
    queryFn: async () => {
      const result = await api.GET("/api/v1/student/exploratory");
      return result.response.status === 204 ? null : unwrap(result);
    },
  });
}

/** The warm-up check before a course (S6, D61). The server picks every next question and works out the result. */
export type Warmup = components["schemas"]["WarmupOut"];

export function useStartWarmup() {
  return useMutation({
    mutationFn: async (courseSlug: string) =>
      unwrap(await api.POST("/api/v1/warmup/{course_slug}/start", { params: { path: { course_slug: courseSlug } } })),
  });
}

export function useAnswerWarmup() {
  return useMutation({
    mutationFn: async ({ id, choice }: { id: number; choice: number }) =>
      unwrap(
        await api.POST("/api/v1/warmup/attempts/{warmup_id}/answer", {
          params: { path: { warmup_id: id } },
          body: { choice_index: choice },
        }),
      ),
  });
}
