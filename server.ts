/**
 * Custom server: Next.js + Socket.IO on one port.
 *   dev:  npm run dev     (tsx server.ts)
 *   prod: npm run build && npm start  (bundled to dist/server.mjs)
 */
import { createServer } from "node:http";
import next from "next";
import { attachSocketServer } from "./src/server/socket";

const port = Number(process.env.PORT || 3000);
const hostname = process.env.HOSTNAME || "0.0.0.0";
const dev = process.env.NODE_ENV !== "production";

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

async function main() {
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
