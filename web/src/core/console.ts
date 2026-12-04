"use client";

import { useQuery } from "@tanstack/react-query";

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
