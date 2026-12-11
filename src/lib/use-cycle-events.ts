"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { AWARDS_EVENT, CYCLE_EVENT, type AwardsEvent, type CycleEvent } from "./realtime-shared";

let socket: Socket | undefined;
function getSocket() {
  socket ??= io({ path: "/socket.io" });
  if (socket.disconnected) socket.connect();
  return socket;
}

/** Round events from somewhere other than the socket: a practice game in the browser. */
export type CycleEventSource = { subscribe: (listener: (e: CycleEvent) => void) => () => void };
const SourceContext = createContext<CycleEventSource | null>(null);
/** Games inside this get their events from it instead of the live connection. */
export const CycleEventSourceProvider = SourceContext.Provider;

/** Subscribe to live round updates. Returns whether the live connection is up. */
export function useCycleEvents(cycleId: number, onEvent: (e: CycleEvent) => void) {
  const handler = useRef(onEvent);
  useEffect(() => {
    handler.current = onEvent;
  });
  const [connected, setConnected] = useState(false);
  const source = useContext(SourceContext);

  useEffect(() => {
    const listener = (e: CycleEvent) => {
      if (e.cycleId === cycleId) handler.current(e);
    };
    const up = () => setConnected(true);
    const down = () => setConnected(false);
    if (source) {
      up();
      return source.subscribe(listener);
    }
    const s = getSocket();
    s.on(CYCLE_EVENT, listener);
    s.on("connect", up);
    s.on("disconnect", down);
    if (s.connected) up();
    return () => {
      s.off(CYCLE_EVENT, listener);
      s.off("connect", up);
      s.off("disconnect", down);
    };
  }, [cycleId, source]);

  return connected;
}

/** Subscribe to one awards event's live updates. Returns whether the live connection is up. */
export function useAwardsEvents(eventId: number, onEvent: (e: AwardsEvent) => void) {
  const handler = useRef(onEvent);
  useEffect(() => {
    handler.current = onEvent;
  });
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const s = getSocket();
    const listener = (e: AwardsEvent) => {
      if (e.eventId === eventId) handler.current(e);
    };
    const up = () => setConnected(true);
    const down = () => setConnected(false);
    s.on(AWARDS_EVENT, listener);
    s.on("connect", up);
    s.on("disconnect", down);
    if (s.connected) up();
    return () => {
      s.off(AWARDS_EVENT, listener);
      s.off("connect", up);
      s.off("disconnect", down);
    };
  }, [eventId]);

  return connected;
}
