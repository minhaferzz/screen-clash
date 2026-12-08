/**
 * Awards: nominee pools, the ranked-choice count, event names and periods.
 * Shared between server and browser (the setup page previews pools as dates change).
 */

/** Most nominations each member makes per category */
export const NOMINATIONS_PER_MEMBER = 3;
/** The most-nominated this many make the ballot */
export const BALLOT_SIZE = 5;

// ── Pools ──────────────────────────────────────────────────────────────────

export type CategoryType = "movie" | "person" | "member";
export type PoolId =
  | "picture"
  | "actor"
  | "actress"
  | "supporting"
  | "director"
  | "villain"
  | "worst"
  | "pick"
  | "writein";

export const POOLS: Record<PoolId, { type: CategoryType; name: string; blurb: string }> = {
  picture: { type: "movie", name: "Best Picture", blurb: "Every movie we watched." },
  actor: { type: "person", name: "Best Actor", blurb: "The top-billed men (by TMDB gender)." },
  actress: { type: "person", name: "Best Actress", blurb: "The top-billed women (by TMDB gender)." },
  supporting: {
    type: "person",
    name: "Best Supporting Performance",
    blurb: "The rest of the top-10 cast, minus anyone up for Actor or Actress.",
  },
  director: { type: "person", name: "Best Director", blurb: "Directors of the movies we watched." },
  villain: { type: "person", name: "Best Villain", blurb: "Anyone in the cast, plus write-ins." },
  worst: { type: "movie", name: "Worst Movie", blurb: "Every movie we watched. Be honest." },
  pick: { type: "member", name: "Best Pick", blurb: "Members whose nominations we watched." },
  writein: { type: "movie", name: "Best Quote", blurb: "Write-ins only." },
};

export const DEFAULT_POOLS: PoolId[] = [
  "picture",
  "actor",
  "actress",
  "supporting",
  "director",
  "villain",
  "worst",
  "pick",
];

export function isPoolId(v: unknown): v is PoolId {
  return typeof v === "string" && v in POOLS;
}

/** What the pools are built from: the movie nights in an event's period. */
export type PeriodData = {
  nights: {
    cycleId: number;
    /** YYYY-MM-DD */
    date: string;
    movieId: number;
    title: string;
    year: number | null;
    poster: string | null;
    /** Who nominated the movie we watched */
    pickerId: number | null;
  }[];
  credits: {
    movieId: number;
    personId: number;
    name: string;
    gender: number;
    photo: string | null;
    role: "cast" | "director";
    character: string | null;
    order: number;
  }[];
  members: { id: number; name: string; avatarUrl: string | null }[];
};

export type NomineeKind = "movie" | "person" | "member" | "writein";

/** Something that can be nominated, and how to show it. */
export type PoolEntry = {
  key: string;
  label: string;
  sub: string;
  img: string | null;
  kind: NomineeKind;
  movieId?: number;
  personId?: number;
  userId?: number;
};

const TOP_BILLED_MEN = 3;
const TOP_BILLED_WOMEN = 5;
const CAST_DEPTH = 10;

/** A performance is lead or supporting, never both. */
function isLead(c: PeriodData["credits"][number]) {
  return (c.gender === 2 && c.order < TOP_BILLED_MEN) || (c.gender === 1 && c.order < TOP_BILLED_WOMEN);
}

export const movieKey = (movieId: number) => `m${movieId}`;
export const personKey = (personId: number, movieId: number) => `p${personId}-m${movieId}`;
export const memberKey = (userId: number) => `u${userId}`;
export const writeInKey = (text: string) => `w:${text.trim().toLowerCase().replace(/\s+/g, " ")}`;

/** A category's nominee pool, in watch order (people by billing within a movie). */
export function buildPool(pool: PoolId, data: PeriodData): PoolEntry[] {
  // A movie watched twice in the period is one nominee.
  const seen = new Set<number>();
  const movies = data.nights.filter((n) => !seen.has(n.movieId) && seen.add(n.movieId));
  const watchOrder = new Map(movies.map((n, i) => [n.movieId, i]));
  const titleOf = new Map(movies.map((n) => [n.movieId, n.title]));
  const credits = data.credits
    .filter((c) => watchOrder.has(c.movieId) && (c.role === "director" || c.order < CAST_DEPTH))
    .sort((a, b) => watchOrder.get(a.movieId)! - watchOrder.get(b.movieId)! || a.order - b.order);
  const cast = credits.filter((c) => c.role === "cast");

  const movieEntry = (n: (typeof movies)[number]): PoolEntry => ({
    key: movieKey(n.movieId),
    label: n.title,
    sub: n.year ? String(n.year) : "",
    img: n.poster,
    kind: "movie",
    movieId: n.movieId,
  });
  const personEntry = (c: (typeof credits)[number]): PoolEntry => ({
    key: personKey(c.personId, c.movieId),
    label: c.name,
    sub: c.role === "director" ? titleOf.get(c.movieId)! : `${c.character || "—"} · ${titleOf.get(c.movieId)}`,
    img: c.photo,
    kind: "person",
    personId: c.personId,
    movieId: c.movieId,
  });

  switch (pool) {
    case "picture":
    case "worst":
      return movies.map(movieEntry);
    case "actor":
      return cast.filter((c) => c.gender === 2 && isLead(c)).map(personEntry);
    case "actress":
      return cast.filter((c) => c.gender === 1 && isLead(c)).map(personEntry);
    case "supporting":
      return cast.filter((c) => c.order >= 1 && !isLead(c)).map(personEntry);
    case "director":
      return credits.filter((c) => c.role === "director").map(personEntry);
    case "villain":
      return cast.map(personEntry);
    case "pick": {
      const picks = new Map<number, number>();
      for (const n of data.nights) if (n.pickerId != null) picks.set(n.pickerId, (picks.get(n.pickerId) ?? 0) + 1);
      return data.members
        .filter((m) => picks.has(m.id))
        .map((m) => ({
          key: memberKey(m.id),
          label: m.name,
          sub: `${picks.get(m.id)} pick${picks.get(m.id) === 1 ? "" : "s"} watched`,
          img: m.avatarUrl,
          kind: "member" as const,
          userId: m.id,
        }));
    }
    case "writein":
      return [];
  }
}

// ── The count ──────────────────────────────────────────────────────────────

export type CountRound = {
  /** First-choice votes for each nominee still in, most first */
  tally: [nomineeId: number, votes: number][];
  /** Who's out after this round (everyone on zero goes together); empty on the last */
  out: number[];
  /** Last place was a tie, settled by the tiebreak */
  tiebreak?: boolean;
};

/**
 * Instant runoff: count first choices among nominees still in; if nobody has a majority of
 * the ballots that still count, the last-placed nominee is out and those ballots move to
 * their next choice. Everyone with no first choices at all goes out together. Otherwise a tie
 * for last knocks out whoever sits lowest across all ballots (unranked counts as below every
 * rank), then whoever made the ballot last.
 * Winner is null when nobody ranked anyone.
 */
export function instantRunoff(
  ballots: number[][],
  nomineeIds: number[],
): { rounds: CountRound[]; winner: number | null } {
  const alive = new Set(nomineeIds);
  const ballotsIn = ballots.map((b) => b.filter((id) => alive.has(id))).filter((b) => b.length > 0);
  if (!ballotsIn.length || !nomineeIds.length) return { rounds: [], winner: null };

  const depth = (id: number) =>
    ballotsIn.reduce((s, b) => s + (b.includes(id) ? b.indexOf(id) : nomineeIds.length), 0);
  const rounds: CountRound[] = [];
  for (;;) {
    const tally = new Map([...alive].map((id) => [id, 0]));
    let live = 0;
    for (const b of ballotsIn) {
      const top = b.find((id) => alive.has(id));
      if (top !== undefined) {
        tally.set(top, tally.get(top)! + 1);
        live++;
      }
    }
    const sorted = [...tally].sort((a, b) => b[1] - a[1] || depth(a[0]) - depth(b[0]) || a[0] - b[0]);
    if (alive.size === 1 || sorted[0][1] * 2 > live) {
      rounds.push({ tally: sorted, out: [] });
      return { rounds, winner: sorted[0][0] };
    }
    const low = sorted[sorted.length - 1][1];
    const last = sorted.filter(([, v]) => v === low).map(([id]) => id);
    if (low === 0) {
      // Somebody has votes (ballotsIn isn't empty), so this never empties the field.
      rounds.push({ tally: sorted, out: last });
      for (const id of last) alive.delete(id);
      continue;
    }
    const out = last.sort((a, b) => depth(b) - depth(a) || b - a)[0];
    rounds.push({ tally: sorted, out: [out], tiebreak: last.length > 1 });
    alive.delete(out);
  }
}

// ── Names ──────────────────────────────────────────────────────────────────

/** 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st, 101st, 111th */
export function ordinal(n: number) {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
}

/** "2nd Demo Movie Club Awards", without "Awards Awards" for a group named "… Awards". */
export function defaultEventName(n: number, groupName: string) {
  return `${ordinal(n)} ${groupName.trim().replace(/\s+awards$/i, "")} Awards`;
}

// ── Periods (YYYY-MM-DD strings compare in date order) ──────────────────────

export const isIsoDate = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
export const dayNum = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86_400_000;
export const fromDayNum = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10);

/** "Mar 31, 2026" (or "Mar 31") */
export function periodDate(d: string, withYear = true) {
  return new Date(dayNum(d) * 86_400_000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: withYear ? "numeric" : undefined,
    timeZone: "UTC",
  });
}

/** "Jan 1 to Mar 31, 2026" · "Dec 26, 2025 to Dec 31, 2026" */
export function periodLabel(start: string, end: string) {
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${periodDate(start, !sameYear)} to ${periodDate(end)}`;
}

export type Preset = "thisYear" | "lastYear" | "thisQuarter" | "lastQuarter";
export const PRESETS: { id: Preset; label: string }[] = [
  { id: "thisYear", label: "This year" },
  { id: "lastYear", label: "Last year" },
  { id: "thisQuarter", label: "This quarter" },
  { id: "lastQuarter", label: "Last quarter" },
];

export function presetRange(p: Preset, today: string): { start: string; end: string } {
  const y = +today.slice(0, 4);
  const q = Math.floor((+today.slice(5, 7) - 1) / 3);
  const quarter = (yy: number, qq: number) => {
    const first = qq * 3 + 1;
    const next = qq === 3 ? `${yy + 1}-01-01` : `${yy}-${String(first + 3).padStart(2, "0")}-01`;
    return { start: `${yy}-${String(first).padStart(2, "0")}-01`, end: fromDayNum(dayNum(next) - 1) };
  };
  if (p === "thisYear") return { start: `${y}-01-01`, end: `${y}-12-31` };
  if (p === "lastYear") return { start: `${y - 1}-01-01`, end: `${y - 1}-12-31` };
  if (p === "thisQuarter") return quarter(y, q);
  return q === 0 ? quarter(y - 1, 3) : quarter(y, q - 1);
}

// ── The live reveal ────────────────────────────────────────────────────────

/**
 * Where a reveal step lands. 0: the lobby, before the host starts. Then for award k
 * (from 0): 2k + 1 sealed, 2k + 2 opened. 2n + 1 and up: the curtain call with every winner.
 */
export function revealPosition(step: number, awards: number) {
  if (step <= 0) return { stage: "lobby" as const, index: 0, opened: false };
  if (step > awards * 2) return { stage: "finale" as const, index: awards, opened: true };
  return { stage: "award" as const, index: Math.floor((step - 1) / 2), opened: (step - 1) % 2 === 1 };
}

/** The last step: the curtain call. */
export const finaleStep = (awards: number) => awards * 2 + 1;

/** How many awards' envelopes are open at this step (what members may see). */
export const awardsOpened = (step: number, awards: number) => Math.min(awards, Math.max(0, Math.floor(step / 2)));
