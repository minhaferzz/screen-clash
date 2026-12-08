/** MOCKUP helpers: nominee pools for a period, dates, and event names. Browser-safe. */

export type NightRow = {
  cycleId: number;
  /** YYYY-MM-DD */
  date: string;
  movieId: number;
  title: string;
  year: number | null;
  poster: string | null;
  avg: number | null;
  pickerId: number | null;
};
export type Credit = {
  movieId: number;
  personId: number;
  name: string;
  gender: number;
  photo: string | null;
  role: "cast" | "director";
  character: string | null;
  order: number;
};
export type Fav = { cycleId: number; personId: number };
export type Member = { id: number; name: string; avatarUrl: string | null };

export type Nominee = {
  key: string;
  label: string;
  sub: string;
  img: string | null;
  kind: "poster" | "face" | "member" | "writein";
  userId?: number;
  /** How the simulated members lean: higher gets more nominations and better ranks */
  score: number;
};
export type Category = {
  id: string;
  name: string;
  type: "movie" | "person" | "member";
  blurb: string;
  pool: Nominee[];
};

// ── Names ────────────────────────────────────────────────────────────────────

/** 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st, 101st, 111th */
export function ordinal(n: number) {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
}

/** "2nd Demo Movie Club Awards", without doubling up on a group already named "… Awards". */
export function defaultEventName(n: number, groupName: string) {
  const base = groupName.trim().replace(/\s+awards$/i, "");
  return `${ordinal(n)} ${base} Awards`;
}

// ── Dates (YYYY-MM-DD strings compare in order) ─────────────────────────────

export const dayNum = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86_400_000;
export const fromDayNum = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10);
export const fmtDate = (d: string, withYear = true) =>
  new Date(dayNum(d) * 86_400_000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: withYear ? "numeric" : undefined,
    timeZone: "UTC",
  });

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
    const m = qq * 3 + 1;
    const start = `${yy}-${String(m).padStart(2, "0")}-01`;
    const end = fromDayNum(dayNum(`${qq === 3 ? yy + 1 : yy}-${String(qq === 3 ? 1 : m + 3).padStart(2, "0")}-01`) - 1);
    return { start, end };
  };
  if (p === "thisYear") return { start: `${y}-01-01`, end: `${y}-12-31` };
  if (p === "lastYear") return { start: `${y - 1}-01-01`, end: `${y - 1}-12-31` };
  if (p === "thisQuarter") return quarter(y, q);
  return q === 0 ? quarter(y - 1, 3) : quarter(y, q - 1);
}

// ── Pools ────────────────────────────────────────────────────────────────────

export function buildCategories(nights: NightRow[], allCredits: Credit[], allFavs: Fav[], members: Member[]): Category[] {
  const movieIds = new Set(nights.map((n) => n.movieId));
  const cycleIds = new Set(nights.map((n) => n.cycleId));
  const credits = allCredits.filter((c) => movieIds.has(c.movieId));
  const favCount = new Map<number, number>();
  for (const f of allFavs) if (cycleIds.has(f.cycleId)) favCount.set(f.personId, (favCount.get(f.personId) ?? 0) + 1);
  const titleOf = new Map(nights.map((n) => [n.movieId, n.title]));
  const avgOf = new Map(nights.map((n) => [n.movieId, n.avg ?? 5]));

  const movieNominee = (n: NightRow, score: number): Nominee => ({
    key: `m${n.cycleId}`,
    label: n.title,
    sub: n.year ? String(n.year) : "",
    img: n.poster,
    kind: "poster",
    score,
  });
  const personNominee = (c: Credit, score: number): Nominee => ({
    key: `p${c.personId}-m${c.movieId}`,
    label: c.name,
    sub: c.role === "director" ? titleOf.get(c.movieId)! : `${c.character || "—"} · ${titleOf.get(c.movieId)}`,
    img: c.photo,
    kind: "face",
    score,
  });
  const perfScore = (c: Credit) =>
    (favCount.get(c.personId) ?? 0) * 3 + (10 - c.order) * 0.3 + (avgOf.get(c.movieId) ?? 5) * 0.4;
  const cast = credits.filter((c) => c.role === "cast");
  // A performance is lead or supporting, never both.
  const isLead = (c: Credit) => (c.gender === 2 && c.order < 3) || (c.gender === 1 && c.order < 5);

  const picks = new Map<number, number[]>();
  for (const n of nights) {
    if (n.pickerId != null) picks.set(n.pickerId, [...(picks.get(n.pickerId) ?? []), n.avg ?? 5]);
  }

  return [
    {
      id: "picture",
      name: "Best Picture",
      type: "movie",
      blurb: "Every movie we watched in this period.",
      pool: nights.map((n) => movieNominee(n, n.avg ?? 5)),
    },
    {
      id: "actor",
      name: "Best Actor",
      type: "person",
      blurb: "Top-billed men (TMDB gender).",
      pool: cast.filter((c) => c.gender === 2 && c.order < 3).map((c) => personNominee(c, perfScore(c))),
    },
    {
      id: "actress",
      name: "Best Actress",
      type: "person",
      blurb: "Top-billed women (TMDB gender).",
      pool: cast.filter((c) => c.gender === 1 && c.order < 5).map((c) => personNominee(c, perfScore(c))),
    },
    {
      id: "supporting",
      name: "Best Supporting Performance",
      type: "person",
      blurb: "The rest of the top-10 cast, minus anyone up for Actor or Actress.",
      pool: cast.filter((c) => c.order >= 1 && !isLead(c)).map((c) => personNominee(c, perfScore(c) - 1)),
    },
    {
      id: "director",
      name: "Best Director",
      type: "person",
      blurb: "Directors of these movies.",
      pool: credits.filter((c) => c.role === "director").map((c) => personNominee(c, avgOf.get(c.movieId) ?? 5)),
    },
    {
      id: "villain",
      name: "Best Villain",
      type: "person",
      blurb: "No data can spot a villain: anyone in the cast, plus write-ins.",
      pool: cast.map((c) => personNominee(c, 3 + ((c.personId * 7) % 10) / 2)),
    },
    {
      id: "worst",
      name: "Worst Movie",
      type: "movie",
      blurb: "Every movie we watched in this period. Be honest.",
      pool: nights.map((n) => movieNominee(n, 10 - (n.avg ?? 5))),
    },
    {
      id: "pick",
      name: "Best Pick",
      type: "member",
      blurb: "Whose nominations made for the best nights.",
      pool: members
        .filter((u) => picks.has(u.id))
        .map((u) => {
          const avgs = picks.get(u.id)!;
          const avg = avgs.reduce((a, b) => a + b, 0) / avgs.length;
          return {
            key: `u${u.id}`,
            label: u.name,
            sub: `${avgs.length} pick${avgs.length === 1 ? "" : "s"} · avg ${avg.toFixed(1)}`,
            img: u.avatarUrl,
            kind: "member" as const,
            userId: u.id,
            score: avg,
          };
        }),
    },
  ];
}
