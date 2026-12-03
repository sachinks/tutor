"use client";

import { useQuery } from "@tanstack/react-query";

import { api, unwrap } from "./api";

/** This installation's switches (D55): is sign-up open, and is it a demo with made-up data (tester banner)? */
export function useSite() {
  return useQuery({
    queryKey: ["site"],
    queryFn: async () => unwrap(await api.GET("/api/v1/site")),
    staleTime: 60 * 60 * 1000, // set per deployment; changes only with a redeploy
  });
}
