import type { NextConfig } from "next";

// The browser only ever talks to this site; /api/* is forwarded to the Django platform, so login cookies and CSRF
// work as same-origin (D42, D45). Locally Django runs on :8000; on Render API_ORIGIN is the platform's URL.
const apiOrigin = (process.env.API_ORIGIN ?? "http://127.0.0.1:8000").replace(/\/$/, "");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }];
  },
};

export default nextConfig;
