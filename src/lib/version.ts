/** Which build is running. Both are baked in by next.config.ts when the app is built. */
export const APP_VERSION = process.env.APP_VERSION || "dev";

/** Short commit hash, or null when the build didn't know it. */
export const APP_COMMIT = process.env.APP_COMMIT || null;

/** Where APP_COMMIT can be looked up. */
export const commitUrl = (commit: string) =>
  `https://github.com/minhaferzz/screen-clash/commit/${commit}`;
