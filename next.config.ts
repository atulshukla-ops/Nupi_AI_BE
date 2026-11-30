import type { NextConfig } from "next";

/** Backend only: this app serves the /api routes and has no pages. */
const nextConfig: NextConfig = {
  devIndicators: false,
};

export default nextConfig;
