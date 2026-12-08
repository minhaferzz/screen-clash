/**
 * Timing the server and the games agree on. Shared between server and browser.
 */

/**
 * A chance game's next round can't start within this long of the last one: the wheel's
 * show (spin ≈4.5s, throw-out ≈1.2s, gap closing ≈0.7s) runs about 6.5s, and two people
 * tapping at once shouldn't both count. The play button counts it down.
 */
export const ROUND_COOLDOWN_MS = 7000;
