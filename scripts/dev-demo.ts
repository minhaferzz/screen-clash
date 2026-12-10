/**
 * Run the dev server against the demo database (see seed-demo.ts), next to the normal one:
 *   npm run dev:demo   →  http://localhost:3010, signed in via /dev-login as alex@demo.test
 */
process.env.DATABASE_PATH = process.env.DEMO_DATABASE_PATH ?? "data/demo.db";
// The demo never imports from Postgres.
delete process.env.DATABASE_URL;
process.env.PORT ??= "3010";
// Separate build folder so it doesn't fight the regular dev server's .next lock.
process.env.NEXT_DIST_DIR = ".next-demo";

void import("../server");
