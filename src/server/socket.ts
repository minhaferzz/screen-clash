/**
 * Socket.IO for live updates (spinner rounds, nominations, lock-in).
 * Runs inside the custom server (server.ts), alongside Next.js, in the same process:
 * server actions broadcast through the instance stored on globalThis (see src/lib/realtime.ts).
 */
import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { sharedClient } from "../db/client";
import { emailFromRequest, parseCookies } from "../lib/identity";
import { GROUP_ROOM, IO_GLOBAL } from "../lib/realtime-shared";

export function attachSocketServer(httpServer: HttpServer) {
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
        remoteAddress: socket.handshake.address,
      });
      if (!email) return next(new Error("unauthorized"));
      const { rows } = await sharedClient().execute({
        sql: `select u.id, u.name from users u
          join group_members m on m.user_id = u.id
          where u.email = ? limit 1`,
        args: [email],
      });
      const row = rows[0] ? { id: Number(rows[0].id), name: String(rows[0].name) } : undefined;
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
