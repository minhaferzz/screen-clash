import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import type { NextConfig } from "next";

/** The commit this build is from: GIT_SHA from CI (the image has no .git), else git itself. */
function buildCommit(): string {
  if (process.env.GIT_SHA) return process.env.GIT_SHA.slice(0, 7);
  try {
    return execSync("git rev-parse --short=7 HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "";
  }
}

const nextConfig: NextConfig = {
  // Baked in at build time, shown at the bottom of Settings and by /api/health (src/lib/version.ts).
  env: {
    APP_VERSION: JSON.parse(readFileSync("package.json", "utf8")).version,
    APP_COMMIT: buildCommit(),
  },
  // `npm run dev:demo` builds into its own folder so it can run beside `npm run dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Dev only: let phones and other devices on the home network use the dev server by
  // the Mac's address. Without this Next refuses their dev requests (the HMR socket), the
  // page never hydrates, and nothing on it responds to taps. Private ranges only.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "*.local"],
  // No `output: "standalone"`: the app runs under a custom server (server.ts) for
  // Socket.IO, and standalone output can't be combined with a custom server.
  // Database drivers (native code) stay plain Node dependencies rather than being bundled.
  serverExternalPackages: ["@libsql/client", "libsql", "postgres"],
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
