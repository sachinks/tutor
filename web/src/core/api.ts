import createClient, { type Middleware } from "openapi-fetch";

import type { paths } from "./api-schema";

/** The one error shape every Django endpoint returns (D34). */
export type ApiErrorBody = {
  error: { code: string; message: string; fields: Record<string, string[]>; request_id: string };
};

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fields: Record<string, string[]> = {},
    public readonly requestId = "",
  ) {
    super(message);
  }
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.split("; ").find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

/** Django needs the CSRF cookie's value echoed in X-CSRFToken on every logged-in change (API_CONTRACTS §1). */
const csrf: Middleware = {
  async onRequest({ request }) {
    if (SAFE_METHODS.has(request.method)) return request;
    let token = readCookie("csrftoken");
    if (!token) {
      await fetch("/api/v1/auth/csrf", { credentials: "same-origin" });
      token = readCookie("csrftoken");
    }
    if (token) request.headers.set("X-CSRFToken", token);
    return request;
  },
};

/** Typed client for /api/v1. Same origin: the Next.js server forwards /api/* to Django (next.config.ts). */
export const api = createClient<paths>({ baseUrl: "", credentials: "same-origin" });
api.use(csrf);

/** Turns an openapi-fetch result into data, or throws an ApiError carrying Django's code and message. */
export function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  if (result.response.ok && result.data !== undefined) return result.data;
  const body = result.error as Partial<ApiErrorBody> | undefined;
  throw new ApiError(
    result.response.status,
    body?.error?.code ?? "server_error",
    body?.error?.message ?? "Something went wrong. Please try again.",
    body?.error?.fields ?? {},
    body?.error?.request_id ?? "",
  );
}
