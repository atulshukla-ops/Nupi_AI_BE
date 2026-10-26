import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* Hide the floating dev-tools button; it collides with the sidebar footer. */
  devIndicators: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
