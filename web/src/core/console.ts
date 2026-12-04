"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "./api";
import type { components } from "./api-schema";

/** The admin console (A1, A10; D63). Read-only numbers; the server decides what each role sees. */

export type ConsoleHome = components["schemas"]["ConsoleHomeOut"];

export const CONSOLE_ROLES = new Set(["super_admin", "operations", "curriculum_lead"]);
/** Roles whose home is the console rather than the studio. */
export const CONSOLE_FIRST = new Set(["super_admin", "operations"]);

export function useConsoleHome() {
  return useQuery({
    queryKey: ["console", "home"],
    queryFn: async () => unwrap(await api.GET("/api/v1/console/home")),
    refetchInterval: 60_000,
  });
}

export type SafetyQueue = components["schemas"]["SafetyQueueOut"];
export type SafetyFlag = components["schemas"]["SafetyFlagDetailOut"];

export function useSafetyQueue(status: string) {
  return useQuery({
    queryKey: ["console", "safety", status],
    queryFn: async () => unwrap(await api.GET("/api/v1/console/safety", { params: { query: { status } } })),
  });
}

export function useSafetyFlag(id: number | null) {
  return useQuery({
    queryKey: ["console", "safety", "flag", id],
    enabled: id !== null,
    queryFn: async () =>
      unwrap(await api.GET("/api/v1/console/safety/{flag_id}", { params: { path: { flag_id: id ?? 0 } } })),
  });
}

export function useUpdateFlag(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: { status: "reviewed" | "closed"; note: string }) =>
      unwrap(await api.POST("/api/v1/console/safety/{flag_id}", { params: { path: { flag_id: id } }, body })),
    onSuccess: (flag) => {
      client.setQueryData(["console", "safety", "flag", id], flag);
      void client.invalidateQueries({ queryKey: ["console", "safety"], exact: false });
      void client.invalidateQueries({ queryKey: ["console", "home"] });
    },
  });
}
