/**
 * Prize drop's choreography. The server decides which slot the token lands in; the
 * bounces on the way down are derived from the round's id, so every screen plays the same
 * fall without the server sending it.
 */

/** A small seeded random number generator (mulberry32). */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rows of pegs on the board. */
export const PEG_ROWS = 8;

/**
 * The token's x position (in slot widths, 0 = left edge) above each row of pegs, then in
 * its slot. Each bounce moves it half a slot left or right; it ends in the middle of
 * slot `target` of `slots`. Built from the bottom up so it's sure to land there.
 */
export function dropPath(slots: number, target: number, seed: number): number[] {
  const rand = seeded(seed);
  const xs = [target + 0.5];
  for (let row = 0; row < PEG_ROWS; row++) {
    const x = xs[xs.length - 1];
    const left = x - 0.5 >= 0.25;
    const right = x + 0.5 <= slots - 0.25;
    const goLeft = left && (!right || rand() < 0.5);
    xs.push(goLeft ? x - 0.5 : x + 0.5);
  }
  return xs.reverse();
}
