"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { api, ApiError, unwrap } from "./api";

export const ME_KEY = ["me"] as const;

/** The logged-in account, or null when nobody is logged in (401). */
export function useMe() {
  return useQuery({
    queryKey: ME_KEY,
    queryFn: async () => {
      try {
        return unwrap(await api.GET("/api/v1/me"));
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
  });
}

export type LoginValues = { identifier: string; password: string };

export function useLogin() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (values: LoginValues) => unwrap(await api.POST("/api/v1/auth/login", { body: values })),
    onSuccess: (me) => {
      client.clear(); // never show the previous account's data
      client.setQueryData(ME_KEY, me);
    },
  });
}

export function useLogout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => unwrap(await api.POST("/api/v1/auth/logout")),
    onSettled: () => {
      client.clear(); // courses, progress and plans belong to the account that just left
      client.setQueryData(ME_KEY, null);
    },
  });
}

/** For pages behind login: sends a logged-out visitor to /login. Returns the me query. */
export function useRequireLogin() {
  const router = useRouter();
  const me = useMe();
  useEffect(() => {
    if (me.data === null) router.replace("/login");
  }, [me.data, router]);
  return me;
}
