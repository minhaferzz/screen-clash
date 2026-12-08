/**
 * The race's choreography. The server decides who finishes where; how each lane gets
 * there (bursts, stumbles, a lead that changes hands) comes from the round's id, so every
 * screen plays the same race.
 */

import { seeded } from "../shared/seeded";

/** Moves in a race. */
export const RACE_STEPS = 14;

export type Move = "burst" | "stumble" | null;
export type Frame = { pos: number[]; moves: Move[] };

/**
 * Which place (0 = first) each lane finishes in. A heat: `last` comes last and the rest
 * are shuffled. One big race: from the decided order (movie ids, winner first).
 */
export function placesFor(
  lineup: number[],
  seed: number,
  outcome: { last: number } | { order: number[] },
): number[] {
  if ("order" in outcome) return lineup.map((id) => outcome.order.indexOf(id));
  const rand = seeded(seed ^ 0x5eed);
  const others = lineup.map((_, i) => i).filter((i) => i !== outcome.last);
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  const places = lineup.map(() => 0);
  others.forEach((lane, place) => (places[lane] = place));
  places[outcome.last] = lineup.length - 1;
  return places;
}

/**
 * Every lane's position (0 = start, 1 = the finish line) after each move, from the start
 * to the moment the winner crosses the line. `close` is the pair to make a photo finish:
 * the top two in one big race, the bottom two in a heat.
 */
export function raceFrames(places: number[], close: "top" | "bottom", seed: number): Frame[] {
  const rand = seeded(seed);
  const n = places.length;

  // Where each place ends up when the winner crosses, a few lengths apart.
  const gaps = Array.from({ length: n - 1 }, (_, p) => {
    const photo = close === "top" ? p === 0 : p === n - 2;
    return photo ? 0.008 + rand() * 0.008 : 0.025 + rand() * 0.045;
  });
  const spread = gaps.reduce((a, b) => a + b, 0);
  const squeeze = spread > 0.4 ? 0.4 / spread : 1;
  const finish = (place: number) => 1 - gaps.slice(0, place).reduce((a, b) => a + b, 0) * squeeze;

  // Each lane's moves: uneven strides with the odd burst or stumble, some fast starters and
  // some late chargers, scaled so the lane ends exactly at its finish.
  const lanes = places.map((place) => {
    const late = rand() * 2 - 1;
    const moves: Move[] = [];
    const strides: number[] = [];
    for (let s = 0; s < RACE_STEPS; s++) {
      let stride = (0.6 + rand() * 0.8) * (1 + late * (s / (RACE_STEPS - 1) - 0.5));
      let move: Move = null;
      const r = rand();
      if (s > 0 && r < 0.1) {
        stride *= 2.4;
        move = "burst";
      } else if (s > 0 && r < 0.18) {
        stride *= 0.15;
        move = "stumble";
      }
      strides.push(Math.max(stride, 0.02));
      moves.push(move);
    }
    const total = strides.reduce((a, b) => a + b, 0);
    let at = 0;
    const pos = strides.map((st) => (at += (st / total) * finish(place)));
    return { pos, moves };
  });

  return [
    { pos: places.map(() => 0), moves: places.map(() => null) },
    ...Array.from({ length: RACE_STEPS }, (_, s) => ({
      pos: lanes.map((l) => l.pos[s]),
      moves: lanes.map((l) => l.moves[s]),
    })),
  ];
}
