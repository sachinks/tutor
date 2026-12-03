import { type NextRequest, NextResponse } from "next/server";

import { edgeIp, visitorIp } from "@/core/client-ip";

/**
 * Runs before /api/* is forwarded to Django (next.config.ts). Django sees the web server as "the client" for every
 * visitor, so this passes the visitor's real IP along with a secret Django checks (D55): rate limits stay per
 * visitor, and consent records keep the parent's IP as evidence. Without TUTOR_WEB_PROXY_TOKEN (local, CI, Docker)
 * nothing is added. Headers a visitor sends under these names are always removed, so they can't claim an IP.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.delete("x-tutor-client-ip");
  headers.delete("x-tutor-proxy-token");

  const token = process.env.TUTOR_WEB_PROXY_TOKEN;
  // Prefer the edge network's own header (D56): Render's X-Forwarded-For hop count isn't documented.
  const edgeHeader = process.env.TUTOR_CLIENT_IP_HEADER;
  const ip =
    (edgeHeader ? edgeIp(request.headers.get(edgeHeader)) : null) ??
    visitorIp(request.headers.get("x-forwarded-for"), Number(process.env.TUTOR_TRUSTED_PROXIES ?? "0"));
  if (token && ip) {
    headers.set("x-tutor-client-ip", ip);
    headers.set("x-tutor-proxy-token", token);
  }
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: "/api/:path*" };
