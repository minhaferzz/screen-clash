/** Mystery pick types shared by the server and the browser. */

export type MysteryMode = "pick" | "knockout";

export const MYSTERY_MODES: Record<MysteryMode, { name: string; hint: string }> = {
  pick: { name: "The chosen door wins", hint: "Call a door; whatever's behind it is the pick" },
  knockout: { name: "Door by door", hint: "Each opened door is out; the last one standing wins" },
};

export function isMysteryMode(v: unknown): v is MysteryMode {
  return v === "pick" || v === "knockout";
}

/** A door as a viewer may see it: what's behind it stays secret until it's opened. */
export type DoorView = {
  number: number;
  /** Null while the door is closed (and the game isn't over) */
  movieId: number | null;
  open: boolean;
  openedBy: string | null;
};
