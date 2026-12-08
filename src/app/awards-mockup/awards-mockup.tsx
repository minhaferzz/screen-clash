"use client";

/**
 * MOCKUP of the year-end awards flow: setup → nominations → voting → reveal. Only the
 * nominee pools are real (from the watch log); the other members' nominations and
 * ballots are simulated with seeded randomness, and nothing is saved.
 */
import { useMemo, useState } from "react";
import { Avatar } from "@/components/avatar";
import {
  buildCategories,
  dayNum,
  defaultEventName,
  fmtDate,
  presetRange,
  PRESETS,
  type Category,
  type Credit,
  type Fav,
  type Member,
  type NightRow,
  type Nominee,
  type Preset,
} from "./pools";

type Cat = Category & { on: boolean };
type CatSetting = { name?: string; on?: boolean };
type Round = { tally: [string, number][]; out: string | null };

const PHASES = ["Setup", "Nominations", "Voting", "Reveal"] as const;
const NOMS_PER_PERSON = 3;
const BALLOT_SIZE = 5;

// ── Seeded randomness so the simulation is the same on every load ──────────────
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

/** Each other member nominates up to three, leaning toward higher scores. */
function simulatedNominations(cat: Category, others: Member[]) {
  const counts = new Map<string, number>();
  for (const m of others) {
    const rand = rng(hash(cat.id) ^ (m.id * 2654435761));
    const ranked = cat.pool
      .map((n) => ({ n, v: n.score + rand() * 4 }))
      .sort((a, b) => b.v - a.v)
      .slice(0, NOMS_PER_PERSON);
    for (const { n } of ranked) counts.set(n.key, (counts.get(n.key) ?? 0) + 1);
  }
  return counts;
}

/** Instant runoff: drop last place until someone has a majority of live ballots. */
function instantRunoff(ballots: string[][], keys: string[]): { rounds: Round[]; winner: string } {
  const alive = new Set(keys);
  const rounds: Round[] = [];
  for (;;) {
    const tally = new Map([...alive].map((k) => [k, 0]));
    let live = 0;
    for (const b of ballots) {
      const top = b.find((k) => alive.has(k));
      if (top) {
        tally.set(top, tally.get(top)! + 1);
        live++;
      }
    }
    const sorted = [...tally].sort((a, b) => b[1] - a[1]);
    if (sorted[0][1] * 2 > live || alive.size <= 1) {
      rounds.push({ tally: sorted, out: null });
      return { rounds, winner: sorted[0][0] };
    }
    // Tie for last: knock out whoever sits lowest across all ballots.
    const low = sorted[sorted.length - 1][1];
    const tied = sorted.filter(([, v]) => v === low).map(([k]) => k);
    const depth = (k: string) => ballots.reduce((s, b) => s + (b.indexOf(k) === -1 ? 9 : b.indexOf(k)), 0);
    const out = tied.sort((a, b) => depth(b) - depth(a))[0];
    rounds.push({ tally: sorted, out });
    alive.delete(out);
  }
}

// ── The mockup ───────────────────────────────────────────────────────────────

export function AwardsMockup({
  groupName,
  number,
  me,
  members,
  nights,
  credits,
  favs,
}: {
  groupName: string;
  number: number;
  me: number;
  members: Member[];
  nights: NightRow[];
  credits: Credit[];
  favs: Fav[];
}) {
  const others = useMemo(() => members.filter((m) => m.id !== me), [members, me]);
  const [phase, setPhase] = useState(0);

  // The period: a preset to start, then any dates.
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const [preset, setPreset] = useState<Preset | null>("thisYear");
  const [range, setRange] = useState(() => presetRange("thisYear", today));
  const [nameEdit, setNameEdit] = useState<string | null>(null);
  const eventName = nameEdit ?? defaultEventName(number, groupName);
  const included = useMemo(
    () => nights.filter((n) => n.date >= range.start && n.date <= range.end),
    [nights, range],
  );

  // Categories follow the period; renames, switches and extra categories stick.
  const [settings, setSettings] = useState<Record<string, CatSetting>>({});
  const [extras, setExtras] = useState<Category[]>([]);
  const categories = useMemo(
    () => [...buildCategories(included, credits, favs, members), ...extras],
    [included, credits, favs, members, extras],
  );
  const cats: Cat[] = categories.map((c) => ({
    ...c,
    name: settings[c.id]?.name ?? c.name,
    on: settings[c.id]?.on ?? true,
  }));
  const [myNoms, setMyNoms] = useState<Record<string, string[]>>({});
  const [writeIns, setWriteIns] = useState<Record<string, Nominee[]>>({});
  const [myRanks, setMyRanks] = useState<Record<string, string[]>>({});

  const live = cats.filter((c) => c.on && c.pool.length + (writeIns[c.id]?.length ?? 0) > 0);
  const simNoms = useMemo(
    () => new Map(categories.map((c) => [c.id, simulatedNominations(c, others)])),
    [categories, others],
  );

  const countFor = (catId: string, key: string) =>
    (simNoms.get(catId)?.get(key) ?? 0) + (myNoms[catId]?.includes(key) ? 1 : 0);

  /** The five most-nominated make the ballot. */
  const ballotFor = (c: Cat) =>
    [...c.pool, ...(writeIns[c.id] ?? [])]
      .map((n) => ({ n, count: countFor(c.id, n.key) }))
      .filter((x) => x.count > 0)
      .sort((a, b) => b.count - a.count || b.n.score - a.n.score)
      .slice(0, BALLOT_SIZE)
      .map((x) => x.n);

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:space-y-8 sm:px-6 sm:py-10">
      <div className="rounded-lg border border-dashed border-gold/50 bg-gold/5 px-4 py-2 text-sm text-gold">
        Mockup: only the nominee pools are real. Everyone else&apos;s nominations and ballots are
        simulated, and nothing is saved.
      </div>

      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">{groupName}</p>
        <h1 className="font-display text-4xl leading-none tracking-wide sm:text-6xl">{eventName}</h1>
        <p className="text-muted">
          Honoring {included.length} movie night{included.length === 1 ? "" : "s"} from {fmtDate(range.start)} to{" "}
          {fmtDate(range.end)} · {members.length} voters
        </p>
      </header>

      <ol className="grid grid-cols-4 gap-1 text-xs sm:text-sm">
        {PHASES.map((p, i) => (
          <li key={p}>
            <button
              onClick={() => setPhase(i)}
              className={`w-full rounded-md px-2 py-2 text-left transition ${
                i === phase
                  ? "bg-gold text-black"
                  : i < phase
                    ? "bg-surface-2 text-foreground"
                    : "bg-surface text-muted hover:text-foreground"
              }`}
            >
              <span className="opacity-60">{i + 1}.</span> {p}
            </button>
          </li>
        ))}
      </ol>

      {phase === 0 && (
        <>
          <Period
            nights={nights}
            included={included}
            range={range}
            today={today}
            preset={preset}
            onPreset={(p) => (setPreset(p), setRange(presetRange(p, today)))}
            onRange={(r) => (setPreset(null), setRange(r))}
            name={eventName}
            defaultName={defaultEventName(number, groupName)}
            onName={setNameEdit}
          />
          <Setup
            cats={cats}
            update={(id, patch) => setSettings((s) => ({ ...s, [id]: { ...s[id], ...patch } }))}
            addCategory={() =>
              setExtras((e) => [
                ...e,
                {
                  id: `custom${e.length}`,
                  name: "Best Quote",
                  type: "movie",
                  blurb: "A category of your own: write-ins only.",
                  pool: [],
                },
              ])
            }
            canStart={included.length > 0}
            onNext={() => setPhase(1)}
          />
        </>
      )}
      {phase === 1 && (
        <Nominations
          cats={live}
          others={others}
          countFor={countFor}
          myNoms={myNoms}
          setMyNoms={setMyNoms}
          writeIns={writeIns}
          setWriteIns={setWriteIns}
          ballotFor={ballotFor}
          onNext={() => setPhase(2)}
        />
      )}
      {phase === 2 && (
        <Voting
          cats={live}
          others={others}
          ballotFor={ballotFor}
          myRanks={myRanks}
          setMyRanks={setMyRanks}
          onNext={() => setPhase(3)}
        />
      )}
      {phase === 3 && <Reveal cats={live} others={others} ballotFor={ballotFor} myRanks={myRanks} />}
    </main>
  );
}

// ── 1a. The period and name (admin) ───────────────────────────────────────────

const EDGE_DAYS = 21;

function Period({
  nights,
  included,
  range,
  today,
  preset,
  onPreset,
  onRange,
  name,
  defaultName,
  onName,
}: {
  nights: NightRow[];
  included: NightRow[];
  range: { start: string; end: string };
  today: string;
  preset: Preset | null;
  onPreset: (p: Preset) => void;
  onRange: (r: { start: string; end: string }) => void;
  name: string;
  defaultName: string;
  onName: (n: string | null) => void;
}) {
  const s = dayNum(range.start);
  const e = dayNum(range.end);
  const pad = Math.max(30, Math.round((e - s) * 0.12));
  const view0 = s - pad;
  const view1 = e + pad;
  const pct = (d: number) => ((d - view0) / (view1 - view0)) * 100;
  const inView = nights.filter((n) => dayNum(n.date) >= view0 && dayNum(n.date) <= view1);
  const months: string[] = [];
  for (let d = view0; d <= view1; d++) {
    const iso = new Date(d * 86_400_000).toISOString().slice(0, 10);
    if (iso.endsWith("-01")) months.push(iso);
  }
  const include = (n: NightRow) =>
    onRange(n.date < range.start ? { start: n.date, end: range.end } : { start: range.start, end: n.date });
  const nearby = nights
    .filter((n) => n.date < range.start || n.date > range.end)
    .map((n) => ({ n, gap: n.date < range.start ? s - dayNum(n.date) : dayNum(n.date) - e }))
    .filter((x) => x.gap <= EDGE_DAYS)
    .sort((a, b) => a.gap - b.gap);

  return (
    <section className="space-y-5 rounded-xl border border-border bg-surface p-4 sm:p-6">
      <div className="space-y-1">
        <label className="text-xs font-semibold uppercase tracking-widest text-muted" htmlFor="event-name">
          Name
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <input
            id="event-name"
            value={name}
            onChange={(ev) => onName(ev.target.value)}
            className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2 font-display text-2xl tracking-wide outline-none focus:border-gold"
          />
          {name !== defaultName && (
            <button onClick={() => onName(null)} className="text-sm text-gold hover:underline">
              Back to “{defaultName}”
            </button>
          )}
        </div>
        <p className="text-xs text-muted">
          Numbered in order and saved when it starts, so renaming the group later won&apos;t change it.
        </p>
      </div>

      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted">Which movie nights?</p>
        <div className="flex flex-wrap items-center gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => onPreset(p.id)}
              className={`rounded-full px-3 py-1 text-sm ${
                preset === p.id ? "bg-gold text-black" : "bg-surface-2 text-muted hover:text-foreground"
              }`}
            >
              {p.label}
            </button>
          ))}
          <span
            className={`rounded-full px-3 py-1 text-sm ${preset === null ? "bg-gold text-black" : "text-muted"}`}
          >
            Custom
          </span>
          <span className="ml-auto flex items-center gap-2 text-sm">
            <input
              type="date"
              value={range.start}
              max={range.end}
              onChange={(ev) => ev.target.value && onRange({ start: ev.target.value, end: range.end })}
              className="rounded-md border border-border bg-background px-2 py-1 [color-scheme:dark]"
            />
            to
            <input
              type="date"
              value={range.end}
              min={range.start}
              onChange={(ev) => ev.target.value && onRange({ start: range.start, end: ev.target.value })}
              className="rounded-md border border-border bg-background px-2 py-1 [color-scheme:dark]"
            />
          </span>
        </div>

        {/* The timeline: every movie night as a poster, the chosen period shaded. */}
        <div className="relative h-28 select-none overflow-hidden rounded-lg bg-background">
          <div
            className="absolute inset-y-0 border-x border-gold/60 bg-gold/10"
            style={{ left: `${pct(s)}%`, width: `${pct(e + 1) - pct(s)}%` }}
          />
          {months.map((m) => (
            <div key={m} className="absolute inset-y-0 border-l border-viz-grid" style={{ left: `${pct(dayNum(m))}%` }}>
              <span className="absolute bottom-1 left-1 text-[0.65rem] text-muted">
                {fmtDate(m, false).replace(/ 1$/, "")}
                {m.slice(5, 7) === "01" ? ` ${m.slice(0, 4)}` : ""}
              </span>
            </div>
          ))}
          {today >= fmtIso(view0) && today <= fmtIso(view1) && (
            <div className="absolute inset-y-0 border-l border-dashed border-marquee/70" style={{ left: `${pct(dayNum(today))}%` }}>
              <span className="absolute right-1 top-1 text-[0.6rem] text-marquee">today</span>
            </div>
          )}
          {inView.map((n) => {
            const isIn = n.date >= range.start && n.date <= range.end;
            return (
              <button
                key={n.cycleId}
                title={`${fmtDate(n.date)} · ${n.title}${isIn ? "" : " (click to include)"}`}
                onClick={() => !isIn && include(n)}
                className={`absolute top-4 w-7 -translate-x-1/2 transition hover:z-10 hover:scale-125 ${
                  isIn ? "" : "cursor-pointer opacity-40 grayscale hover:opacity-100 hover:grayscale-0"
                }`}
                style={{ left: `${pct(dayNum(n.date) + 0.5)}%` }}
              >
                <PosterChip n={n} />
              </button>
            );
          })}
        </div>

        {nearby.length > 0 && (
          <ul className="space-y-1.5">
            {nearby.map(({ n, gap }) => (
              <li
                key={n.cycleId}
                className="flex flex-wrap items-center gap-2 rounded-md border border-marquee/40 bg-marquee/10 px-3 py-2 text-sm"
              >
                <span className="w-5 shrink-0">
                  <PosterChip n={n} />
                </span>
                <span>
                  <span className="text-muted">{fmtDate(n.date)} ·</span> {n.title}
                  <span className="text-muted">
                    {" "}
                    — just outside, {gap} day{gap === 1 ? "" : "s"} {n.date < range.start ? "before the start" : "after the end"}
                  </span>
                </span>
                <button onClick={() => include(n)} className="ml-auto rounded bg-surface-2 px-2 py-0.5 text-gold hover:bg-border">
                  Include it
                </button>
              </li>
            ))}
          </ul>
        )}

        <div>
          <p className="mb-2 text-sm">
            <span className="font-semibold text-gold">{included.length}</span> movie night
            {included.length === 1 ? "" : "s"} included
            <span className="text-muted"> · these fill the nominee pools below</span>
          </p>
          {included.length === 0 ? (
            <p className="text-sm text-muted">No movie nights in these dates.</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {included.map((n) => (
                <li key={n.cycleId} className="flex items-center gap-2 rounded-full bg-surface-2 py-1 pl-1 pr-3 text-xs">
                  <span className="w-4 overflow-hidden rounded-full">
                    <PosterChip n={n} />
                  </span>
                  <span className="text-muted">{fmtDate(n.date, false)}</span> {n.title}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

const fmtIso = (d: number) => new Date(d * 86_400_000).toISOString().slice(0, 10);

function PosterChip({ n }: { n: NightRow }) {
  return n.poster ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={n.poster} alt="" className="aspect-[2/3] w-full rounded-sm object-cover shadow" />
  ) : (
    <div className="aspect-[2/3] w-full rounded-sm bg-surface-2" />
  );
}

// ── 1b. Categories (admin) ────────────────────────────────────────────────────

function Setup({
  cats,
  update,
  addCategory,
  canStart,
  onNext,
}: {
  cats: Cat[];
  update: (id: string, patch: CatSetting) => void;
  addCategory: () => void;
  canStart: boolean;
  onNext: () => void;
}) {
  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-display text-3xl tracking-wide text-gold">Categories</h2>
        <p className="text-sm text-muted">
          Admins only. Rename, switch off, or add your own. Nominee pools fill in from the movie nights above and
          their TMDB credits.
        </p>
      </div>
      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
        {cats.map((c) => (
          <li key={c.id} className={`flex items-center gap-3 px-4 py-3 ${c.on ? "" : "opacity-45"}`}>
            <PoolPreview pool={c.pool} />
            <div className="min-w-0 flex-1">
              <input
                value={c.name}
                onChange={(e) => update(c.id, { name: e.target.value })}
                className="w-full bg-transparent font-semibold outline-none focus:text-gold"
              />
              <p className="truncate text-xs text-muted">
                {c.blurb} · <span className="text-foreground">{c.pool.length} in the pool</span>
              </p>
            </div>
            <span className="hidden rounded-full bg-surface-2 px-2 py-0.5 text-xs text-muted sm:inline">
              {c.type === "movie" ? "Movies" : c.type === "person" ? "People" : "Members"}
            </span>
            <button
              role="switch"
              aria-checked={c.on}
              onClick={() => update(c.id, { on: !c.on })}
              className={`relative h-6 w-11 shrink-0 rounded-full transition ${c.on ? "bg-gold" : "bg-surface-2"}`}
            >
              <span
                className={`absolute top-1 size-4 rounded-full bg-black transition-all ${c.on ? "left-6" : "left-1 bg-muted"}`}
              />
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={addCategory}
          className="rounded-md border border-border px-3 py-2 text-sm text-muted hover:text-foreground"
        >
          + Add a category
        </button>
        {canStart ? (
          <PrimaryButton onClick={onNext}>Open nominations →</PrimaryButton>
        ) : (
          <span className="text-sm text-muted">Pick dates with at least one movie night.</span>
        )}
      </div>
    </section>
  );
}

function PoolPreview({ pool }: { pool: Nominee[] }) {
  return (
    <div className="flex shrink-0 -space-x-3">
      {pool.slice(0, 3).map((n) => (
        <Thumb key={n.key} n={n} className="w-8 ring-2 ring-surface" />
      ))}
      {pool.length === 0 && <div className="grid h-12 w-8 place-items-center rounded bg-surface-2 text-muted">✎</div>}
    </div>
  );
}

// ── 2. Nominations ────────────────────────────────────────────────────────────

function Nominations({
  cats,
  others,
  countFor,
  myNoms,
  setMyNoms,
  writeIns,
  setWriteIns,
  ballotFor,
  onNext,
}: {
  cats: Cat[];
  others: Member[];
  countFor: (catId: string, key: string) => number;
  myNoms: Record<string, string[]>;
  setMyNoms: (f: (m: Record<string, string[]>) => Record<string, string[]>) => void;
  writeIns: Record<string, Nominee[]>;
  setWriteIns: (f: (m: Record<string, Nominee[]>) => Record<string, Nominee[]>) => void;
  ballotFor: (c: Cat) => Nominee[];
  onNext: () => void;
}) {
  const [catId, setCatId] = useState(cats[0]?.id);
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [draft, setDraft] = useState("");
  const cat = cats.find((c) => c.id === catId) ?? cats[0];
  if (!cat) return null;

  const mine = myNoms[cat.id] ?? [];
  const toggle = (key: string) =>
    setMyNoms((m) => {
      const cur = m[cat.id] ?? [];
      if (cur.includes(key)) return { ...m, [cat.id]: cur.filter((k) => k !== key) };
      if (cur.length >= NOMS_PER_PERSON) return m;
      return { ...m, [cat.id]: [...cur, key] };
    });
  const pool = [...(writeIns[cat.id] ?? []), ...cat.pool]
    .filter((n) => (n.label + n.sub).toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => countFor(cat.id, b.key) - countFor(cat.id, a.key) || b.score - a.score);
  const shown = showAll || query ? pool : pool.slice(0, 12);
  const onBallot = new Set(ballotFor(cat).map((n) => n.key));

  const addWriteIn = () => {
    const label = draft.trim();
    if (!label || mine.length >= NOMS_PER_PERSON) return;
    const n: Nominee = { key: `w${cat.id}-${label}`, label, sub: "Write-in", img: null, kind: "writein", score: 6 };
    setWriteIns((w) => ({ ...w, [cat.id]: [...(w[cat.id] ?? []), n] }));
    setMyNoms((m) => ({ ...m, [cat.id]: [...(m[cat.id] ?? []), n.key] }));
    setDraft("");
  };

  return (
    <section className="grid gap-6 lg:grid-cols-[14rem_1fr]">
      <CategoryList cats={cats} active={cat.id} onPick={(id) => (setCatId(id), setShowAll(false), setQuery(""))}>
        {(c) => `${(myNoms[c.id] ?? []).length}/${NOMS_PER_PERSON}`}
      </CategoryList>

      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-3xl tracking-wide text-gold">{cat.name}</h2>
            <p className="text-sm text-muted">
              Nominate up to {NOMS_PER_PERSON}. The five with the most nominations make the ballot.
            </p>
          </div>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search the pool…"
            className="w-48 rounded-md border border-border bg-surface px-3 py-1.5 text-sm outline-none focus:border-gold"
          />
        </div>

        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
          {shown.map((n) => {
            const picked = mine.includes(n.key);
            const count = countFor(cat.id, n.key);
            return (
              <button
                key={n.key}
                onClick={() => toggle(n.key)}
                className={`group relative text-left transition ${picked ? "" : "opacity-90 hover:opacity-100"}`}
              >
                <Thumb n={n} className={`w-full ${picked ? "ring-2 ring-gold" : ""}`} />
                {count > 0 && (
                  <span
                    className={`absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[0.65rem] font-semibold ${
                      onBallot.has(n.key) ? "bg-gold text-black" : "bg-black/70 text-foreground"
                    }`}
                  >
                    {count} nom{count === 1 ? "" : "s"}
                  </span>
                )}
                {picked && (
                  <span className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-gold text-sm font-bold text-black">
                    ✓
                  </span>
                )}
                <p className="mt-1 truncate text-sm font-medium">{n.label}</p>
                <p className="truncate text-xs text-muted">{n.sub}</p>
              </button>
            );
          })}
        </div>
        {!showAll && !query && pool.length > shown.length && (
          <button onClick={() => setShowAll(true)} className="text-sm text-gold hover:underline">
            Show all {pool.length} →
          </button>
        )}

        <div className="flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addWriteIn()}
            placeholder={cat.type === "movie" ? "Write in something else…" : "Write in someone else…"}
            className="min-w-0 flex-1 rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-gold"
          />
          <button onClick={addWriteIn} className="rounded-md bg-surface-2 px-3 text-sm hover:bg-border">
            Add write-in
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <Turnout others={others} done={others.length} label="have nominated" />
          <PrimaryButton onClick={onNext}>Close nominations, open voting →</PrimaryButton>
        </div>
      </div>
    </section>
  );
}

// ── 3. Voting ─────────────────────────────────────────────────────────────────

function Voting({
  cats,
  others,
  ballotFor,
  myRanks,
  setMyRanks,
  onNext,
}: {
  cats: Cat[];
  others: Member[];
  ballotFor: (c: Cat) => Nominee[];
  myRanks: Record<string, string[]>;
  setMyRanks: (f: (m: Record<string, string[]>) => Record<string, string[]>) => void;
  onNext: () => void;
}) {
  const [i, setI] = useState(0);
  const cat = cats[i];
  if (!cat) return null;
  const ballot = ballotFor(cat);
  const ranks = myRanks[cat.id] ?? [];
  const tap = (key: string) =>
    setMyRanks((m) => {
      const cur = m[cat.id] ?? [];
      return { ...m, [cat.id]: cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key] };
    });
  const votedCats = cats.filter((c) => (myRanks[c.id] ?? []).length > 0).length;

  return (
    <section className="grid gap-6 lg:grid-cols-[14rem_1fr]">
      <CategoryList cats={cats} active={cat.id} onPick={(id) => setI(cats.findIndex((c) => c.id === id))}>
        {(c) => ((myRanks[c.id] ?? []).length ? "✓" : "")}
      </CategoryList>

      <div className="space-y-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted">
            Category {i + 1} of {cats.length}
          </p>
          <h2 className="font-display text-4xl tracking-wide text-gold">{cat.name}</h2>
          <p className="text-sm text-muted">
            Tap in order of preference: your favorite first. Rank as many as you like; tap again to take one
            back. Ballots are secret.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
          {ballot.map((n) => {
            const r = ranks.indexOf(n.key);
            return (
              <button key={n.key} onClick={() => tap(n.key)} className="relative text-left">
                <Thumb n={n} className={`w-full transition ${r >= 0 ? "ring-4 ring-gold" : "opacity-80 hover:opacity-100"}`} />
                {r >= 0 && (
                  <span className="absolute -right-2 -top-2 grid size-9 place-items-center rounded-full bg-gold font-display text-xl text-black shadow-lg">
                    {r + 1}
                  </span>
                )}
                <p className="mt-2 truncate font-medium">{n.label}</p>
                <p className="truncate text-xs text-muted">{n.sub}</p>
              </button>
            );
          })}
        </div>

        {ranks.length > 0 && (
          <ol className="flex flex-wrap gap-2 text-sm">
            {ranks.map((k, j) => (
              <li key={k} className="rounded-full bg-surface-2 px-3 py-1">
                <span className="text-gold">{j + 1}.</span> {ballot.find((n) => n.key === k)?.label}
              </li>
            ))}
          </ol>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <Turnout others={others} done={Math.max(1, others.length - 2)} label="have voted" />
          <div className="flex gap-2">
            {i > 0 && (
              <button onClick={() => setI(i - 1)} className="rounded-md border border-border px-4 py-2 text-sm">
                ← Back
              </button>
            )}
            {i < cats.length - 1 ? (
              <PrimaryButton onClick={() => setI(i + 1)}>Next category →</PrimaryButton>
            ) : (
              <PrimaryButton onClick={onNext}>
                Send ballot ({votedCats}/{cats.length}) & go to the reveal →
              </PrimaryButton>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

// ── 4. Reveal ─────────────────────────────────────────────────────────────────

function Reveal({
  cats,
  others,
  ballotFor,
  myRanks,
}: {
  cats: Cat[];
  others: Member[];
  ballotFor: (c: Cat) => Nominee[];
  myRanks: Record<string, string[]>;
}) {
  const results = useMemo(
    () =>
      cats.map((c) => {
        const nominees = ballotFor(c);
        const keys = nominees.map((n) => n.key);
        const ballots = others.map((m) => {
          const rand = rng(hash(c.id + "vote") ^ (m.id * 40503));
          return nominees
            .map((n) => ({ k: n.key, v: n.score + rand() * 5 }))
            .sort((a, b) => b.v - a.v)
            .map((x) => x.k);
        });
        if (myRanks[c.id]?.length) ballots.push(myRanks[c.id]);
        const { rounds, winner } = instantRunoff(ballots, keys);
        return { cat: c, nominees, rounds, winner: nominees.find((n) => n.key === winner)! };
      }),
    // ballotFor is recreated each render but depends only on these.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cats, others, myRanks],
  );
  const [i, setI] = useState(0);
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [showCount, setShowCount] = useState(false);

  if (i >= results.length) {
    return (
      <section className="space-y-6">
        <h2 className="text-center font-display text-5xl tracking-wide text-gold">And the winners are</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {results.map((r) => (
            <div key={r.cat.id} className="space-y-2 rounded-xl border border-border bg-surface p-3 text-center">
              <p className="text-xs font-semibold uppercase tracking-widest text-gold">{r.cat.name}</p>
              <Thumb n={r.winner} className="mx-auto w-24" />
              <p className="truncate text-sm font-medium">{r.winner.label}</p>
            </div>
          ))}
        </div>
        <div className="text-center">
          <button onClick={() => (setI(0), setOpened(new Set()))} className="text-sm text-gold hover:underline">
            ↺ Run the show again
          </button>
        </div>
      </section>
    );
  }

  const r = results[i];
  const isOpen = opened.has(r.cat.id);
  const name = (k: string) => r.nominees.find((n) => n.key === k)?.label ?? k;
  const totalVotes = r.rounds[0].tally.reduce((s, [, v]) => s + v, 0);

  return (
    <section className="space-y-6">
      <style>{`
        @keyframes env-flap { to { transform: rotateX(180deg); } }
        @keyframes env-card { 0% { transform: translateY(40%) scale(.9); opacity: 0 } 100% { transform: none; opacity: 1 } }
        @keyframes env-sink { to { transform: translateY(60%); opacity: 0 } }
      `}</style>
      <div className="text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted">
          Award {i + 1} of {results.length}
        </p>
        <h2 className="font-display text-4xl tracking-wide sm:text-5xl">
          And the award for <span className="text-gold">{r.cat.name}</span> goes to…
        </h2>
      </div>

      <div className="flex flex-wrap justify-center gap-3">
        {r.nominees.map((n) => (
          <div
            key={n.key}
            className={`w-20 text-center transition duration-700 ${
              isOpen && n.key !== r.winner.key ? "opacity-30 grayscale" : ""
            }`}
          >
            <Thumb n={n} className={`w-full ${isOpen && n.key === r.winner.key ? "ring-2 ring-gold" : ""}`} />
            <p className="mt-1 truncate text-xs text-muted">{n.label}</p>
          </div>
        ))}
      </div>

      <div className="relative mx-auto grid h-80 max-w-md place-items-center [perspective:900px]">
        {!isOpen ? (
          <button
            onClick={() => setOpened((s) => new Set(s).add(r.cat.id))}
            className="group relative h-52 w-80 rounded-md bg-[#efe3c2] shadow-[0_20px_60px_rgba(0,0,0,.6)] transition hover:-translate-y-1"
            aria-label="Open the envelope"
          >
            <span
              className="absolute inset-x-0 top-0 h-28 origin-top bg-[#e2d2a8] [clip-path:polygon(0_0,100%_0,50%_100%)]"
              aria-hidden
            />
            <span className="absolute left-1/2 top-[5.5rem] grid size-14 -translate-x-1/2 place-items-center rounded-full bg-marquee text-2xl shadow-md">
              🎬
            </span>
            <span className="absolute inset-x-0 bottom-5 text-center font-display text-xl tracking-widest text-[#6b5a35]">
              Open the envelope
            </span>
          </button>
        ) : (
          <div className="relative">
            <div
              className="pointer-events-none absolute inset-x-0 top-1/2 h-40 rounded-md bg-[#efe3c2]"
              style={{ animation: "env-sink 900ms 700ms ease-in both" }}
            >
              <span
                className="absolute inset-x-0 top-0 h-24 origin-top bg-[#e2d2a8] [clip-path:polygon(0_0,100%_0,50%_100%)]"
                style={{ animation: "env-flap 600ms ease-in both" }}
              />
            </div>
            <div
              className="relative space-y-3 rounded-xl border border-gold/60 bg-surface p-5 text-center shadow-[0_0_60px_rgba(245,196,81,.35)]"
              style={{ animation: "env-card 700ms 500ms cubic-bezier(.2,.9,.3,1.2) both" }}
            >
              <Thumb n={r.winner} className="mx-auto w-36" />
              <p className="font-display text-3xl tracking-wide text-gold">{r.winner.label}</p>
              <p className="text-sm text-muted">{r.winner.sub}</p>
            </div>
          </div>
        )}
      </div>

      {isOpen && (
        <div className="mx-auto max-w-xl space-y-3">
          <button onClick={() => setShowCount(!showCount)} className="text-sm text-gold hover:underline">
            {showCount ? "Hide" : "How the ranked-choice count went"} ({r.rounds.length} round
            {r.rounds.length === 1 ? "" : "s"}, {totalVotes} ballots)
          </button>
          {showCount && (
            <ol className="space-y-3 rounded-xl border border-border bg-surface p-4 text-sm">
              {r.rounds.map((round, j) => {
                const live = round.tally.reduce((s, [, v]) => s + v, 0);
                return (
                  <li key={j} className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-widest text-muted">Round {j + 1}</p>
                    {round.tally.map(([k, v]) => (
                      <div key={k} className="flex items-center gap-2">
                        <span className={`w-40 truncate ${k === round.out ? "text-marquee line-through" : ""}`}>
                          {name(k)}
                        </span>
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
                          <span
                            className={`block h-full ${k === r.winner.key ? "bg-gold" : "bg-viz-axis"}`}
                            style={{ width: `${live ? (v / live) * 100 : 0}%` }}
                          />
                        </span>
                        <span className="w-6 text-right tabular-nums text-muted">{v}</span>
                      </div>
                    ))}
                    {round.out && (
                      <p className="text-xs text-muted">
                        No majority, so {name(round.out)} is out and those ballots move to their next choice.
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}

      <div className="flex justify-between border-t border-border pt-4">
        <button
          onClick={() => (setI(Math.max(0, i - 1)), setShowCount(false))}
          disabled={i === 0}
          className="rounded-md border border-border px-4 py-2 text-sm disabled:opacity-30"
        >
          ← Previous award
        </button>
        <PrimaryButton onClick={() => (setI(i + 1), setShowCount(false))}>
          {i === results.length - 1 ? "All the winners →" : "Next award →"}
        </PrimaryButton>
      </div>
    </section>
  );
}

// ── Shared bits ───────────────────────────────────────────────────────────────

function Thumb({ n, className = "" }: { n: Nominee; className?: string }) {
  const box = `aspect-[2/3] overflow-hidden rounded-lg bg-surface-2 ${className}`;
  if (n.kind === "member") {
    return (
      <div className={`${box} grid place-items-center`}>
        <Avatar userId={n.userId!} name={n.label} url={n.img} size="lg" />
      </div>
    );
  }
  if (!n.img) {
    return (
      <div className={`${box} grid place-items-center p-2 text-center font-display text-lg leading-tight text-muted`}>
        {n.kind === "writein" ? `“${n.label}”` : n.label}
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={n.img} alt="" loading="lazy" className={`${box} object-cover`} />;
}

function CategoryList({
  cats,
  active,
  onPick,
  children,
}: {
  cats: Cat[];
  active: string;
  onPick: (id: string) => void;
  children: (c: Cat) => string;
}) {
  return (
    <nav className="flex gap-1 overflow-x-auto lg:flex-col">
      {cats.map((c) => (
        <button
          key={c.id}
          onClick={() => onPick(c.id)}
          className={`flex shrink-0 items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm ${
            c.id === active ? "bg-surface-2 text-foreground" : "text-muted hover:text-foreground"
          }`}
        >
          <span className="truncate">{c.name}</span>
          <span className="text-xs text-gold">{children(c)}</span>
        </button>
      ))}
    </nav>
  );
}

function Turnout({ others, done, label }: { others: Member[]; done: number; label: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-muted">
      <div className="flex -space-x-2">
        {others.slice(0, done).map((m) => (
          <Avatar key={m.id} userId={m.id} name={m.name} url={m.avatarUrl} size="sm" className="ring-2 ring-background" />
        ))}
      </div>
      {done} of {others.length + 1} {label}
    </div>
  );
}

function PrimaryButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="rounded-md bg-gold px-4 py-2 font-semibold text-black transition hover:bg-gold-dark"
    >
      {children}
    </button>
  );
}
