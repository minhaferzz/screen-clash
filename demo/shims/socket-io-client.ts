export type Socket = unknown;

/** Stub for `socket.io-client` in the static demo (all events come from PracticeRound). */
export function io(): never {
  throw new Error("No live socket in static demo");
}
