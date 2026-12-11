import "server-only";
import type { Server } from "socket.io";
import { AWARDS_EVENT, CYCLE_EVENT, GROUP_ROOM, IO_GLOBAL, type AwardsEvent, type CycleEvent } from "./realtime-shared";

/** Push an update to every connected member. No-op if the socket server isn't running. */
export function broadcast(event: CycleEvent) {
  const io = (globalThis as Record<string, unknown>)[IO_GLOBAL] as Server | undefined;
  io?.to(GROUP_ROOM).emit(CYCLE_EVENT, event);
}

/** Push an awards update to every connected member. */
export function broadcastAwards(event: AwardsEvent) {
  const io = (globalThis as Record<string, unknown>)[IO_GLOBAL] as Server | undefined;
  io?.to(GROUP_ROOM).emit(AWARDS_EVENT, event);
}

/** Drop any live connections held by this user (e.g. removed from the group, or signed out everywhere). */
export function disconnectUser(userId: number) {
  const io = (globalThis as Record<string, unknown>)[IO_GLOBAL] as Server | undefined;
  if (!io) return;
  for (const socket of io.sockets.sockets.values()) {
    if (socket.data.user?.id === userId) socket.disconnect(true);
  }
}
