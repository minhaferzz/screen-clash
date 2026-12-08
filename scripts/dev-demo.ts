/**
 * Run the dev server against the demo database (see seed-demo.ts), next to the normal one:
 *   npm run dev:demo   →  http://localhost:3010, signed in via /dev-login as alex@demo.test
 */
const url = new URL(process.env.DATABASE_URL ?? "");
url.pathname = "/movienight_demo";
process.env.DATABASE_URL = url.toString();
process.env.PORT ??= "3010";
// Separate build folder so it doesn't fight the regular dev server's .next lock.
process.env.NEXT_DIST_DIR = ".next-demo";

void import("../server");
