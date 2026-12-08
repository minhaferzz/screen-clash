import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // `npm run dev:demo` builds into its own folder so it can run beside `npm run dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // No `output: "standalone"`: the app runs under a custom server (server.ts) for
  // Socket.IO, and standalone output can't be combined with a custom server.
  // Postgres driver stays a plain Node dependency rather than being bundled.
  serverExternalPackages: ["postgres"],
  images: {
    // TMDB already serves pre-sized images; skip the optimizer (no sharp needed in the image).
    unoptimized: true,
    remotePatterns: [{ protocol: "https", hostname: "image.tmdb.org" }],
  },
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
