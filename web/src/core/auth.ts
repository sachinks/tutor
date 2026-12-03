"use client";

import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { api, ApiError, unwrap } from "./api";

export const ME_KEY = ["me"] as const;

type Me = Awaited<ReturnType<typeof fetchMe>>;
async function fetchMe() {
  return unwrap(await api.GET("/api/v1/me"));
}

/** After log in, log out or sign-up: the new account everywhere at once, and nothing of the previous one.
 * Not client.clear(): that drops the queries the header and the page are watching, so a component that stays on
 * screen (the header) kept showing the old account. Reset keeps them watched, empties them and refetches. */
export function switchAccount(client: QueryClient, me: Me | null) {
  client.setQueryData(ME_KEY, me);
  void client.resetQueries({ predicate: (query) => query.queryKey[0] !== ME_KEY[0] });
}

/** The logged-in account, or null when nobody is logged in (401). */
export function useMe() {
  return useQuery({
    queryKey: ME_KEY,
    queryFn: async () => {
      try {
        return await fetchMe();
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
    onSuccess: (me) => switchAccount(client, me), // never show the previous account's data
  });
}

export function useLogout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => unwrap(await api.POST("/api/v1/auth/logout")),
    onSettled: () => switchAccount(client, null), // courses, progress and plans belong to the account that left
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
