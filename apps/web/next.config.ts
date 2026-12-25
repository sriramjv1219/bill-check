import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@bill-check/core", "@bill-check/server"],
  cacheComponents: true,
  partialPrefetching: true,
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
