/**
 * Custom server: Next.js + Socket.IO on one port.
 *   dev:  npm run dev     (tsx server.ts)
 *   prod: npm run build && npm start  (bundled to dist/server.mjs)
 */
import { createServer } from "node:http";
import * as nextEnvModule from "@next/env";
import next from "next";
import { prepareDatabase } from "./src/db/prepare";
import { startBackups } from "./src/server/backups";
import { attachSocketServer } from "./src/server/socket";
import { serveSetupNeeded } from "./src/server/setup-needed";

// @next/env is CommonJS, and the two ways this file runs see it differently:
// - dist/server.mjs (production) leaves it outside the bundle, and Node gives a CommonJS
//   package only a default export, so a named import crashes on start;
// - tsx (npm run dev) loads it as CommonJS, where it has no default export.
// Take whichever is there.
type NextEnv = typeof nextEnvModule;
const { loadEnvConfig } =
  (nextEnvModule as NextEnv & { default?: NextEnv }).default ?? nextEnvModule;

const port = Number(process.env.PORT || 3000);
const hostname = process.env.HOSTNAME || "0.0.0.0";
const dev = process.env.NODE_ENV !== "production";

// Load .env files now, the way Next would, so the database setup below sees them: Next only
// loads them later, in app.prepare(). (DATABASE_PATH, and DATABASE_URL for moving a 1.x
// Postgres database over.)
loadEnvConfig(process.cwd(), dev);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

async function main() {
  if ((await prepareDatabase()) === "needs-data-volume") {
    serveSetupNeeded(port, hostname);
    return;
  }
  startBackups();
  await app.prepare();

  const server = createServer((req, res) => handle(req, res));
  attachSocketServer(server);

  // Next's dev server uses its own websocket for hot reload; pass those upgrades through.
  const upgrade = app.getUpgradeHandler();
  server.on("upgrade", (req, socket, head) => {
    if (!req.url?.startsWith("/socket.io")) upgrade(req, socket, head);
  });

  server.listen(port, hostname, () => {
    console.log(`> Screen Clash on http://localhost:${port} (${dev ? "dev" : "production"})`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
