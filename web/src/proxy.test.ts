// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { proxy } from "./proxy";

/** Next.js hands the rewritten request's headers on as x-middleware-request-<name> on the proxy's response. */
function forwarded(headers: Record<string, string>) {
  const response = proxy(new NextRequest("https://web.example/api/v1/me", { headers }));
  return (name: string) => response.headers.get(`x-middleware-request-${name}`);
}

afterEach(() => vi.unstubAllEnvs());

describe("proxy (D55)", () => {
  it("names the visitor to Django, with the shared secret", () => {
    vi.stubEnv("TUTOR_WEB_PROXY_TOKEN", "s3cret");
    vi.stubEnv("TUTOR_TRUSTED_PROXIES", "1");
    const header = forwarded({ "x-forwarded-for": "6.6.6.6, 203.0.113.9" });
    expect(header("x-tutor-client-ip")).toBe("203.0.113.9");
    expect(header("x-tutor-proxy-token")).toBe("s3cret");
  });

  it("prefers the edge network's header to X-Forwarded-For (D56)", () => {
    vi.stubEnv("TUTOR_WEB_PROXY_TOKEN", "s3cret");
    vi.stubEnv("TUTOR_TRUSTED_PROXIES", "1");
    vi.stubEnv("TUTOR_CLIENT_IP_HEADER", "CF-Connecting-IP");
    const header = forwarded({ "cf-connecting-ip": "198.51.100.7", "x-forwarded-for": "198.51.100.7, 10.30.105.19" });
    expect(header("x-tutor-client-ip")).toBe("198.51.100.7");
  });

  it("falls back to X-Forwarded-For when the edge header is missing or not an IP", () => {
    vi.stubEnv("TUTOR_WEB_PROXY_TOKEN", "s3cret");
    vi.stubEnv("TUTOR_TRUSTED_PROXIES", "1");
    vi.stubEnv("TUTOR_CLIENT_IP_HEADER", "CF-Connecting-IP");
    expect(forwarded({ "x-forwarded-for": "203.0.113.9" })("x-tutor-client-ip")).toBe("203.0.113.9");
    const bad = forwarded({ "cf-connecting-ip": "nonsense", "x-forwarded-for": "203.0.113.9" });
    expect(bad("x-tutor-client-ip")).toBe("203.0.113.9");
  });

  it("drops what a visitor sends under those names", () => {
    vi.stubEnv("TUTOR_WEB_PROXY_TOKEN", "");
    const header = forwarded({ "x-tutor-client-ip": "1.1.1.1", "x-tutor-proxy-token": "guess" });
    expect(header("x-tutor-client-ip")).toBeNull();
    expect(header("x-tutor-proxy-token")).toBeNull();
  });

  it("adds nothing without a secret (local, CI, Docker)", () => {
    vi.stubEnv("TUTOR_WEB_PROXY_TOKEN", "");
    vi.stubEnv("TUTOR_TRUSTED_PROXIES", "1");
    expect(forwarded({ "x-forwarded-for": "203.0.113.9" })("x-tutor-client-ip")).toBeNull();
  });
});
