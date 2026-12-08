/**
 * Hot potato's choreography. The server decides who's out and how many hops the fuse
 * makes; the path in between is derived from the round's id, so every screen plays the
 * same jumps without the server sending them.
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

/** Parse the server's "hops:N" variant. */
export function hopsOf(variant: string, fallback = 10) {
  const n = Number(variant.replace(/^hops:/, ""));
  return Number.isInteger(n) && n > 1 ? n : fallback;
}

/**
 * Where the fuse sits at each step, ending on `loser`. Never stays put, and avoids
 * bouncing straight back when there's anywhere else to go.
 */
export function hopPath(count: number, loser: number, hops: number, seed: number): number[] {
  if (count < 2) return [loser];
  const rand = seeded(seed);
  const path: number[] = [];
  let at = Math.floor(rand() * count);
  for (let i = 0; i < hops - 1; i++) {
    path.push(at);
    const prev = path[path.length - 2];
    const options = Array.from({ length: count }, (_, k) => k).filter(
      (k) => k !== at && (count < 3 || k !== prev),
    );
    at = options[Math.floor(rand() * options.length)];
  }
  // The last hop lands on the loser; if the fuse is already there, it jumps away first.
  if (path[path.length - 1] === loser) {
    path.push((loser + 1) % count);
  }
  path.push(loser);
  return path;
}

/** Milliseconds before each hop: slow at first, then frantic as the fuse burns down. */
export function hopDelays(hops: number, slowMs: number, fastMs: number): number[] {
  return Array.from({ length: hops }, (_, i) => {
    const t = hops === 1 ? 1 : i / (hops - 1);
    return Math.round(slowMs * (fastMs / slowMs) ** t);
  });
}
