/** The race's types, shared by the server and the browser. */

export type RaceMode = "heats" | "final";

export const RACE_MODES: Record<RaceMode, { name: string; hint: string }> = {
  heats: { name: "Elimination heats", hint: "Last place is out each heat, until one is left" },
  final: { name: "One big race", hint: "Everyone races once; the winner is the pick" },
};

export function isRaceMode(v: unknown): v is RaceMode {
  return v === "heats" || v === "final";
}

/** A heat's variant. One big race's is `race:final:` and the finishing order. */
export const RACE_HEAT = "race:heat";
const FINAL = "race:final:";

/** One big race's variant: the movie ids in finishing order, winner first. */
export function finalVariant(order: number[]) {
  return `${FINAL}${order.join(",")}`;
}

/** The finishing order (winner first) if this is one big race, else null. */
export function finalOrder(variant: string): number[] | null {
  if (!variant.startsWith(FINAL)) return null;
  return variant.slice(FINAL.length).split(",").map(Number);
}
