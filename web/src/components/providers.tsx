"use client";

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

import { ApiError } from "@/core/api";
import { ME_KEY } from "@/core/auth";

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => {
    // A 401 anywhere means the session ended (logged out elsewhere, expired, password changed): mark the visitor as
    // logged out, so pages behind login send them to /login instead of showing "Please log in." mid-page.
    const onError = (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) queryClient.setQueryData(ME_KEY, null);
    };
    const queryClient: QueryClient = new QueryClient({
      queryCache: new QueryCache({ onError }),
      mutationCache: new MutationCache({ onError }),
      defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
    });
    return queryClient;
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
