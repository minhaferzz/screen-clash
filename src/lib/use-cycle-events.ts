"use client";

import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { CYCLE_EVENT, type CycleEvent } from "./realtime-shared";

let socket: Socket | undefined;
function getSocket() {
  socket ??= io({ path: "/socket.io" });
  return socket;
}

/** Subscribe to live round updates. Returns whether the live connection is up. */
export function useCycleEvents(cycleId: number, onEvent: (e: CycleEvent) => void) {
  const handler = useRef(onEvent);
  useEffect(() => {
    handler.current = onEvent;
  });
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const s = getSocket();
    const listener = (e: CycleEvent) => {
      if (e.cycleId === cycleId) handler.current(e);
    };
    const up = () => setConnected(true);
    const down = () => setConnected(false);
    s.on(CYCLE_EVENT, listener);
    s.on("connect", up);
    s.on("disconnect", down);
    if (s.connected) up();
    return () => {
      s.off(CYCLE_EVENT, listener);
      s.off("connect", up);
      s.off("disconnect", down);
    };
  }, [cycleId]);

  return connected;
}
