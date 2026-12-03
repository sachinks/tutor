import { isIP } from "node:net";

/** The visitor's IP from a header the edge network sets and overwrites (CF-Connecting-IP on Render, D56). */
export function edgeIp(value: string | null): string | null {
  const ip = (value ?? "").trim();
  return ip && isIP(ip) ? ip : null;
}

/**
 * The visitor's IP from X-Forwarded-For, trusting only our own proxies (same rule as Django's client_ip): each proxy
 * appends the address it received the request from, so with N trusted proxies the visitor is the Nth entry from the
 * right. Anything further left was written by the visitor and may be forged. null = unknown (don't claim one).
 */
export function visitorIp(forwardedFor: string | null, trustedProxies: number): string | null {
  if (!forwardedFor || trustedProxies <= 0) return null;
  const addresses = forwardedFor
    .split(",")
    .map((a) => a.trim())
    .filter(Boolean);
  if (addresses.length === 0) return null;
  return addresses[addresses.length - Math.min(trustedProxies, addresses.length)] ?? null;
}
