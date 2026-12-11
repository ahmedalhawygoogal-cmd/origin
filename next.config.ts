import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Origin's studio routes are per-user and client-state driven, so there is no
  // useful static shell to prerender. Cache Components (and its prerender
  // validation) is therefore off for this app.
  cacheComponents: false,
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
