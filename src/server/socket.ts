/**
 * Socket.IO for live updates (spinner rounds, nominations, lock-in).
 * Runs inside the custom server (server.ts), alongside Next.js, in the same process:
 * server actions broadcast through the instance stored on globalThis (see src/lib/realtime.ts).
 */
import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import postgres from "postgres";
import { emailFromRequest, parseCookies } from "../lib/identity";
import { GROUP_ROOM, IO_GLOBAL } from "../lib/realtime-shared";

export function attachSocketServer(httpServer: HttpServer) {
  const sql = postgres(process.env.DATABASE_URL ?? "", { max: 2, onnotice: () => {} });
  const io = new Server(httpServer, { path: "/socket.io", serveClient: false });

  // Only group members may listen in.
  io.use(async (socket, next) => {
    try {
      const h = socket.handshake.headers;
      const cookies = parseCookies(h.cookie);
      const email = await emailFromRequest({
        header: (n) => {
          const v = h[n];
          return Array.isArray(v) ? v[0] : v;
        },
        cookie: (n) => cookies[n],
      });
      if (!email) return next(new Error("unauthorized"));
      const [row] = await sql<{ id: number; name: string }[]>`
        select u.id, u.name from users u
        join group_members m on m.user_id = u.id
        where u.email = ${email} limit 1`;
      if (!row) return next(new Error("not a member"));
      socket.data.user = row;
      next();
    } catch (err) {
      next(err instanceof Error ? err : new Error("auth failed"));
    }
  });

  io.on("connection", (socket) => {
    socket.join(GROUP_ROOM);
  });

  (globalThis as Record<string, unknown>)[IO_GLOBAL] = io;
  return io;
}
