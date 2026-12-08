import "server-only";
import type { Server } from "socket.io";
import { CYCLE_EVENT, GROUP_ROOM, IO_GLOBAL, type CycleEvent } from "./realtime-shared";

/** Push an update to every connected member. No-op if the socket server isn't running. */
export function broadcast(event: CycleEvent) {
  const io = (globalThis as Record<string, unknown>)[IO_GLOBAL] as Server | undefined;
  io?.to(GROUP_ROOM).emit(CYCLE_EVENT, event);
}
