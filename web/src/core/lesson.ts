"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "./api";
import type { components } from "./api-schema";

export type Lesson = components["schemas"]["LessonOut"];
export type Attempt = components["schemas"]["AttemptOut"];
export type QuizItem = components["schemas"]["ItemOut"];
export type AnswerResult = components["schemas"]["AnswerResultOut"];
export type QuizResult = components["schemas"]["SubmitOut"];

/** One lesson section as stored by the content studio (content/models.py). Unknown block types are skipped. */
export type Block = { type: string; text?: string; alt?: string };
export type Section = { heading?: string; blocks?: Block[] };

/** "full": a student with consent (progress is recorded). "preview": anyone else, free-module lessons only. */
export type LessonMode = "full" | "preview";

export function useLesson(id: string, mode: LessonMode | null) {
  return useQuery({
    queryKey: ["lesson", id, mode],
    enabled: mode !== null,
    queryFn: async () => {
      if (mode === "full") return unwrap(await api.GET("/api/v1/lessons/{lesson_id}", { params: { path: { lesson_id: id } } }));
      const preview = unwrap(await api.GET("/api/v1/lessons/{lesson_id}/preview", { params: { path: { lesson_id: id } } }));
      return {
        ...preview,
        course_title: "",
        module_title: "",
        skills: [],
        has_quiz: false,
        quiz_in_progress: false,
      } satisfies Lesson;
    },
  });
}

/** Finishing a lesson or a quiz changes home, today's plan and the course page: refetch them. */
function useRefreshLearning() {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries({ queryKey: ["student"] });
    void client.invalidateQueries({ queryKey: ["course"] });
  };
}

export function useFinishLesson(id: string) {
  const refresh = useRefreshLearning();
  return useMutation({
    mutationFn: async () =>
      unwrap(await api.POST("/api/v1/lessons/{lesson_id}/finish", { params: { path: { lesson_id: id } } })),
    onSuccess: refresh,
  });
}

/** Starts the lesson's quiz, or resumes the open attempt (the API returns the same attempt until it is submitted).
 * Starting is a POST with an effect, so it must run exactly once per visit to the quiz page: never refetched while
 * the page is open (staleTime Infinity, no invalidation), dropped as soon as the page closes (gcTime 0) so the next
 * visit asks the server again, and switched off by the caller once the quiz is submitted. Refetching after submit
 * would silently start a new attempt, which keeps the tutor in hint-only mode (bug found in manual testing). */
export function useQuiz(lessonId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["quiz", lessonId],
    enabled,
    staleTime: Infinity,
    gcTime: 0,
    queryFn: async () =>
      unwrap(await api.POST("/api/v1/lessons/{lesson_id}/quiz/start", { params: { path: { lesson_id: lessonId } } })),
  });
}

export function useHint(attemptId: string) {
  return useMutation({
    mutationFn: async (position: number) =>
      unwrap(
        await api.POST("/api/v1/attempts/{attempt_id}/hint", {
          params: { path: { attempt_id: attemptId } },
          body: { position },
        }),
      ),
  });
}

export function useAnswer(attemptId: string) {
  return useMutation({
    mutationFn: async (answer: { position: number; choice_index: number }) =>
      unwrap(
        await api.POST("/api/v1/attempts/{attempt_id}/answers", {
          params: { path: { attempt_id: attemptId } },
          body: answer,
        }),
      ),
  });
}

export function useSubmitQuiz(attemptId: string, lessonId: string) {
  const client = useQueryClient();
  const refresh = useRefreshLearning();
  return useMutation({
    mutationFn: async () =>
      unwrap(await api.POST("/api/v1/attempts/{attempt_id}/submit", { params: { path: { attempt_id: attemptId } } })),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["lesson", lessonId] }); // no longer "in progress"
      refresh();
    },
  });
}
