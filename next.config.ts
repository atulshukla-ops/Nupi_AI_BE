import type { NextConfig } from "next";

/** Backend only: this app serves the /api routes and has no pages. */
const nextConfig: NextConfig = {
  devIndicators: false,
  async headers() {
    return [{
      source: "/api/:path*",
      headers: [
        // Responses are per person and must never be stored by a browser or a proxy.
        { key: "Cache-Control", value: "no-store" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Frame-Options", value: "DENY" },
      ],
    }];
  },
};

export default nextConfig;
