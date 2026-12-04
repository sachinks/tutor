"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "./api";
import type { components } from "./api-schema";

/** Live batches (S8, S11, T6, P6; D67). Meeting links come only for enrolled students and the teacher. */

export type Batch = components["schemas"]["BatchOut"];
export type BatchDetail = components["schemas"]["BatchDetailOut"];
export type LiveSession = components["schemas"]["SessionOut"];
export type BatchAttendance = components["schemas"]["BatchAttendanceOut"];
export type TeacherBatch = components["schemas"]["TeacherBatchOut"];
export type TeacherBatchDetail = components["schemas"]["TeacherBatchDetailOut"];
export type SessionAttendance = components["schemas"]["SessionAttendanceOut"];

export function useBatches() {
  return useQuery({ queryKey: ["batches"], queryFn: async () => unwrap(await api.GET("/api/v1/batches")) });
}

export function useBatch(slug: string) {
  return useQuery({
    queryKey: ["batches", slug],
    retry: false,
    queryFn: async () => unwrap(await api.GET("/api/v1/batches/{slug}", { params: { path: { slug } } })),
  });
}

export function useMySessions(enabled = true) {
  return useQuery({
    queryKey: ["student", "sessions"],
    enabled,
    queryFn: async () => unwrap(await api.GET("/api/v1/student/sessions")),
  });
}

export function useChildAttendance(childId: string) {
  return useQuery({
    queryKey: ["parent", "child", childId, "attendance"],
    queryFn: async () =>
      unwrap(
        await api.GET("/api/v1/parent/children/{child_id}/attendance", { params: { path: { child_id: childId } } }),
      ),
  });
}

export function useTeachBatches() {
  return useQuery({ queryKey: ["teach"], queryFn: async () => unwrap(await api.GET("/api/v1/teach/batches")) });
}

export function useTeachBatch(id: string) {
  return useQuery({
    queryKey: ["teach", id],
    retry: false,
    queryFn: async () => unwrap(await api.GET("/api/v1/teach/batches/{batch_id}", { params: { path: { batch_id: id } } })),
  });
}

export function useSessionAttendance(id: string | null) {
  return useQuery({
    queryKey: ["teach", "session", id],
    enabled: id !== null,
    queryFn: async () =>
      unwrap(
        await api.GET("/api/v1/teach/sessions/{session_id}/attendance", { params: { path: { session_id: id ?? "" } } }),
      ),
  });
}

export function useMarkAttendance(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (marks: { student_id: string; status: "present" | "late" | "absent" }[]) =>
      unwrap(
        await api.PUT("/api/v1/teach/sessions/{session_id}/attendance", {
          params: { path: { session_id: id } },
          body: { marks },
        }),
      ),
    onSuccess: (data) => {
      client.setQueryData(["teach", "session", id], data);
      void client.invalidateQueries({ queryKey: ["teach"], exact: false });
    },
  });
}

/** "Tue 9 Dec, 5:00 pm" in the viewer's clock (IST for families in India). */
export function sessionTime(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}
