/**
 * The ways a round can get from its nominees to a pick. Each selector lives in its own
 * folder under src/app/night/; this is the shared list the rest of the app reads from.
 * Shared between server and browser.
 */

export type Family = "chance" | "together";

export const FAMILIES: Record<Family, { icon: string; name: string; blurb: string }> = {
  chance: { icon: "🎲", name: "Leave it to chance", blurb: "Hands off. Luck decides." },
  together: { icon: "🤝", name: "Decide together", blurb: "The group chooses, matchup by matchup." },
};

export function isFamily(v: unknown): v is Family {
  return v === "chance" || v === "together";
}

export type SelectorId = "wheel" | "race" | "hotPotato" | "prizeDrop" | "headToHead" | "mystery";

export type Selector = {
  id: SelectorId;
  family: Family;
  name: string;
  blurb: string;
  /** Where the show happens */
  href: string;
  /** Status line while it's running, e.g. "Spinning" */
  running: string;
  /** Status line once one movie is left, e.g. "The wheel has chosen" */
  chosen: string;
  /** Label for the button that takes you to it */
  goLabel: string;
  /** Badge on the one movie left, e.g. "Wheel's pick" */
  pickBadge: string;
  /** In a sentence: "overrule the wheel" */
  noun: string;
  /** Most nominees it plays well with (more still works, just crowded); null for any */
  maxMovies: number | null;
};

export const SELECTORS: Record<SelectorId, Selector> = {
  wheel: {
    id: "wheel",
    family: "chance",
    name: "The Showdown",
    blurb: "Spin the wheel. One movie is knocked out per spin until one is left.",
    href: "/night/spin",
    running: "Spinning",
    chosen: "The wheel has chosen",
    goLabel: "To the spinner",
    pickBadge: "Wheel's pick",
    noun: "the wheel",
    maxMovies: 10,
  },
  race: {
    id: "race",
    family: "chance",
    name: "The Race",
    blurb:
      "Posters race in lanes, with bursts of speed and stumbles. Last place is out, or race once and the winner takes it.",
    href: "/night/race",
    running: "The Race",
    chosen: "First past the post",
    goLabel: "To the track",
    pickBadge: "Race winner",
    noun: "the race",
    maxMovies: 10,
  },
  hotPotato: {
    id: "hotPotato",
    family: "chance",
    name: "Hot Potato",
    blurb: "A lit fuse jumps from poster to poster. Whichever it blows up on is out.",
    href: "/night/potato",
    running: "Hot Potato",
    chosen: "Last one standing",
    goLabel: "To the hot potato",
    pickBadge: "Survivor",
    noun: "the potato",
    maxMovies: null,
  },
  prizeDrop: {
    id: "prizeDrop",
    family: "chance",
    name: "Prize Drop",
    blurb: "A token bounces down a board of pegs. Whichever slot it lands in is out.",
    href: "/night/drop",
    running: "Prize Drop",
    chosen: "The board has chosen",
    goLabel: "To the board",
    pickBadge: "Board's pick",
    noun: "the board",
    maxMovies: 10,
  },
  headToHead: {
    id: "headToHead",
    family: "together",
    name: "Head to Head",
    blurb: "A bracket of matchups, two posters at a time. Argue it out and tap the winner.",
    href: "/night/h2h",
    running: "Head to Head",
    chosen: "The bracket has chosen",
    goLabel: "To the bracket",
    pickBadge: "Bracket winner",
    noun: "the bracket",
    maxMovies: null,
  },
  mystery: {
    id: "mystery",
    family: "together",
    name: "Mystery Pick",
    blurb: "Every movie hides behind a numbered door. Call a door blind and see what you got.",
    href: "/night/mystery",
    running: "Mystery Pick",
    chosen: "Behind the door",
    goLabel: "To the doors",
    pickBadge: "Behind the door",
    noun: "the doors",
    maxMovies: 8,
  },
};

export const SELECTOR_LIST = Object.values(SELECTORS);

/**
 * How a game suits this many nominees, for its card: "Good for 5 movies", or a warning
 * once there are more than it plays well with.
 */
export function fitFor(game: Selector, nominees: number): { text: string; crowded: boolean } {
  if (nominees < 2) {
    return {
      text: game.maxMovies ? `Up to ${game.maxMovies} movies` : "Any number of movies",
      crowded: false,
    };
  }
  if (game.maxMovies && nominees > game.maxMovies) {
    return { text: `Best with up to ${game.maxMovies} · ${nominees} nominated`, crowded: true };
  }
  return { text: `Good for ${nominees} movies`, crowded: false };
}

/** "The Showdown, The Race or Hot Potato" */
export const gameNames = (games: Selector[], joiner: "or" | "and" = "and") =>
  new Intl.ListFormat("en", { type: joiner === "or" ? "disjunction" : "conjunction" }).format(
    games.map((g) => g.name),
  );

export function isSelectorId(v: unknown): v is SelectorId {
  return typeof v === "string" && v in SELECTORS;
}

/** The round's selector, or the wheel for rounds that never chose one. */
export function selectorOf(cycle: { selector: string | null }): Selector {
  return isSelectorId(cycle.selector) ? SELECTORS[cycle.selector] : SELECTORS.wheel;
}

/** The games in a family that Surprise me may draw, given the group's exclusions. */
export function surprisePool(family: Family, excluded: readonly string[]): Selector[] {
  return SELECTOR_LIST.filter((s) => s.family === family && !excluded.includes(s.id));
}
