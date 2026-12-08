"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  DEFAULT_POOLS,
  POOLS,
  PRESETS,
  buildPool,
  dayNum,
  defaultEventName,
  fromDayNum,
  periodDate,
  periodLabel,
  presetRange,
  type PeriodData,
  type PoolId,
  type Preset,
} from "@/lib/awards-shared";
import { Thumb, PrimaryButton } from "../shared";
import { createEvent } from "../actions";

type Night = PeriodData["nights"][number];
type CategoryDraft = { uid: number; pool: PoolId; name: string; on: boolean };

/** Nights this close outside the dates get a "just outside, include it?" flag. */
const EDGE_DAYS = 21;

type PastEvent = { name: string; start: string; end: string };

export function SetupForm({
  number,
  groupName,
  data,
  past,
}: {
  number: number;
  groupName: string;
  data: PeriodData;
  /** Earlier awards, to point out nights they already honored */
  past: PastEvent[];
}) {
  const router = useRouter();
  const [today] = useState(() => new Date().toLocaleDateString("en-CA"));
  const [preset, setPreset] = useState<Preset | null>("thisYear");
  const [range, setRange] = useState(() => presetRange("thisYear", today));
  const defaultName = defaultEventName(number, groupName);
  const [name, setName] = useState(defaultName);
  const [cats, setCats] = useState<CategoryDraft[]>(() =>
    DEFAULT_POOLS.map((pool, uid) => ({ uid, pool, name: POOLS[pool].name, on: true })),
  );
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const included = useMemo(
    () => data.nights.filter((n) => n.date >= range.start && n.date <= range.end),
    [data.nights, range],
  );
  const periodData = useMemo(() => ({ ...data, nights: included }), [data, included]);
  const pools = useMemo(
    () => new Map(cats.map((c) => [c.uid, buildPool(c.pool, periodData)])),
    [cats, periodData],
  );
  const update = (uid: number, patch: Partial<CategoryDraft>) =>
    setCats((cs) => cs.map((c) => (c.uid === uid ? { ...c, ...patch } : c)));

  const submit = () => {
    setError(null);
    start(async () => {
      const out = await createEvent({
        name,
        start: range.start,
        end: range.end,
        categories: cats.filter((c) => c.on).map((c) => ({ pool: c.pool, name: c.name })),
      });
      if (out.error) setError(out.error);
      else if (out.href) router.push(out.href);
    });
  };

  return (
    <div className="space-y-6">
      <section className="space-y-5 rounded-xl border border-border bg-surface p-4 sm:p-6">
        <div className="space-y-1">
          <label className="text-xs font-semibold uppercase tracking-widest text-muted" htmlFor="event-name">
            Name
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <input
              id="event-name"
              value={name}
              maxLength={80}
              onChange={(e) => setName(e.target.value)}
              className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2 font-display text-2xl tracking-wide outline-none focus:border-gold"
            />
            {name !== defaultName && (
              <button onClick={() => setName(defaultName)} className="text-sm text-gold hover:underline">
                Back to “{defaultName}”
              </button>
            )}
          </div>
          <p className="text-xs text-muted">
            Numbered in order and saved as it starts, so renaming the group later won&apos;t change it.
          </p>
        </div>

        <Period
          nights={data.nights}
          included={included}
          past={past}
          range={range}
          today={today}
          preset={preset}
          onPreset={(p) => (setPreset(p), setRange(presetRange(p, today)))}
          onRange={(r) => (setPreset(null), setRange(r))}
        />
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="font-display text-3xl tracking-wide text-gold">Categories</h2>
          <p className="text-sm text-muted">
            Rename, switch off, or add your own. Pools fill in from the movie nights above and their TMDB credits.
          </p>
        </div>
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
          {cats.map((c) => {
            const pool = pools.get(c.uid) ?? [];
            return (
              <li key={c.uid} className={`flex items-center gap-3 px-4 py-3 ${c.on ? "" : "opacity-45"}`}>
                <div className="flex w-14 shrink-0 -space-x-3">
                  {pool.slice(0, 3).map((n) => (
                    <Thumb key={n.key} n={n} className="w-7 ring-2 ring-surface" />
                  ))}
                  {pool.length === 0 && (
                    <div className="grid h-11 w-7 place-items-center rounded bg-surface-2 text-muted">✎</div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <input
                    value={c.name}
                    maxLength={80}
                    aria-label="Category name"
                    onChange={(e) => update(c.uid, { name: e.target.value })}
                    className="w-full bg-transparent font-semibold outline-none focus:text-gold"
                  />
                  <p className="truncate text-xs text-muted">
                    {POOLS[c.pool].blurb}
                    {c.pool !== "writein" && <span className="text-foreground"> · {pool.length} in the pool</span>}
                  </p>
                </div>
                {c.uid >= DEFAULT_POOLS.length ? (
                  <button
                    onClick={() => setCats((cs) => cs.filter((x) => x.uid !== c.uid))}
                    className="text-sm text-muted hover:text-marquee"
                  >
                    Remove
                  </button>
                ) : (
                  <button
                    role="switch"
                    aria-checked={c.on}
                    aria-label={`Include ${c.name}`}
                    onClick={() => update(c.uid, { on: !c.on })}
                    className={`relative h-6 w-11 shrink-0 rounded-full transition ${c.on ? "bg-gold" : "bg-surface-2"}`}
                  >
                    <span
                      className={`absolute top-1 size-4 rounded-full transition-all ${c.on ? "left-6 bg-black" : "left-1 bg-muted"}`}
                    />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <button
          onClick={() =>
            setCats((cs) => [
              ...cs,
              { uid: Math.max(...cs.map((c) => c.uid)) + 1, pool: "writein", name: "Best Quote", on: true },
            ])
          }
          className="rounded-md border border-border px-3 py-2 text-sm text-muted hover:text-foreground"
        >
          + Add a write-in category
        </button>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
        {error && <span className="text-sm text-marquee">{error}</span>}
        <span className="text-sm text-muted">
          {included.length} movie night{included.length === 1 ? "" : "s"} · {cats.filter((c) => c.on).length} categories
        </span>
        <PrimaryButton onClick={submit} disabled={pending || !included.length || !name.trim()}>
          {pending ? "Starting…" : "Start the awards: open nominations"}
        </PrimaryButton>
      </div>
    </div>
  );
}

function Period({
  nights,
  included,
  past,
  range,
  today,
  preset,
  onPreset,
  onRange,
}: {
  nights: Night[];
  included: Night[];
  past: PastEvent[];
  range: { start: string; end: string };
  today: string;
  preset: Preset | null;
  onPreset: (p: Preset) => void;
  onRange: (r: { start: string; end: string }) => void;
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
    const iso = fromDayNum(d);
    if (iso.endsWith("-01")) months.push(iso);
  }
  const include = (n: Night) =>
    onRange(n.date < range.start ? { start: n.date, end: range.end } : { start: range.start, end: n.date });
  const nearby = nights
    .filter((n) => n.date < range.start || n.date > range.end)
    .map((n) => ({ n, gap: n.date < range.start ? s - dayNum(n.date) : dayNum(n.date) - e }))
    .filter((x) => x.gap <= EDGE_DAYS)
    .sort((a, b) => a.gap - b.gap);

  return (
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
        <span className={`rounded-full px-3 py-1 text-sm ${preset === null ? "bg-gold text-black" : "text-muted"}`}>
          Custom
        </span>
        <span className="flex items-center gap-2 text-sm sm:ml-auto">
          <input
            type="date"
            aria-label="From"
            value={range.start}
            max={range.end}
            onChange={(ev) => ev.target.value && ev.target.value <= range.end && onRange({ start: ev.target.value, end: range.end })}
            className="rounded-md border border-border bg-background px-2 py-1 [color-scheme:dark]"
          />
          to
          <input
            type="date"
            aria-label="To"
            value={range.end}
            min={range.start}
            onChange={(ev) => ev.target.value && ev.target.value >= range.start && onRange({ start: range.start, end: ev.target.value })}
            className="rounded-md border border-border bg-background px-2 py-1 [color-scheme:dark]"
          />
        </span>
      </div>

      {/* Every movie night as a poster on a timeline, the chosen dates shaded. */}
      <div className="relative h-28 select-none overflow-hidden rounded-lg bg-background">
        <div
          className="absolute inset-y-0 border-x border-gold/60 bg-gold/10"
          style={{ left: `${pct(s)}%`, width: `${pct(e + 1) - pct(s)}%` }}
        />
        {months.map((m) => (
          <div key={m} className="absolute inset-y-0 border-l border-viz-grid" style={{ left: `${pct(dayNum(m))}%` }}>
            <span className="absolute bottom-1 left-1 whitespace-nowrap text-[0.65rem] text-muted">
              {periodDate(m, false).replace(/ 1$/, "")}
              {m.slice(5, 7) === "01" ? ` ${m.slice(0, 4)}` : ""}
            </span>
          </div>
        ))}
        {dayNum(today) >= view0 && dayNum(today) <= view1 && (
          <div
            className="absolute inset-y-0 border-l border-dashed border-marquee/70"
            style={{ left: `${pct(dayNum(today))}%` }}
          >
            <span className="absolute right-1 top-1 text-[0.6rem] text-marquee">today</span>
          </div>
        )}
        {inView.map((n) => {
          const isIn = n.date >= range.start && n.date <= range.end;
          return (
            <button
              key={n.cycleId}
              title={`${periodDate(n.date)} · ${n.title}${isIn ? "" : " (click to include)"}`}
              aria-label={`${periodDate(n.date)}: ${n.title}${isIn ? "" : ", not included"}`}
              onClick={() => !isIn && include(n)}
              className={`absolute top-4 w-7 -translate-x-1/2 transition hover:z-10 hover:scale-125 ${
                isIn ? "cursor-default" : "opacity-40 grayscale hover:opacity-100 hover:grayscale-0"
              }`}
              style={{ left: `${pct(dayNum(n.date) + 0.5)}%` }}
            >
              <Thumb n={{ label: n.title, img: n.poster, kind: "movie" }} className="rounded-sm shadow" />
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
                <Thumb n={{ label: n.title, img: n.poster, kind: "movie" }} className="rounded-sm" />
              </span>
              <span>
                <span className="text-muted">{periodDate(n.date)} ·</span> {n.title}
                <span className="text-muted">
                  {" "}
                  — just outside, {gap} day{gap === 1 ? "" : "s"}{" "}
                  {n.date < range.start ? "before the start" : "after the end"}
                </span>
              </span>
              <button
                onClick={() => include(n)}
                className="ml-auto rounded bg-surface-2 px-2 py-0.5 text-gold hover:bg-border"
              >
                Include it
              </button>
            </li>
          ))}
        </ul>
      )}

      <div>
        <p className="mb-2 text-sm">
          <span className="font-semibold text-gold">{included.length}</span> movie night
          {included.length === 1 ? "" : "s"} from {periodLabel(range.start, range.end)}
          <span className="text-muted"> · these fill the nominee pools</span>
        </p>
        {past
          .map((ev) => ({ ...ev, n: included.filter((n) => n.date >= ev.start && n.date <= ev.end).length }))
          .filter((ev) => ev.n > 0)
          .map((ev) => (
            <p key={ev.name} className="mb-2 text-xs text-muted">
              {ev.n === included.length ? (ev.n === 1 ? "It was" : "All of these were") : `${ev.n} of these were`}{" "}
              already honored in the {ev.name}. Overlapping is fine (a year-end awards after quarterly ones, say).
            </p>
          ))}
        {included.length === 0 ? (
          <p className="text-sm text-muted">No movie nights in these dates yet.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {included.map((n) => (
              <li key={n.cycleId} className="flex items-center gap-2 rounded-full bg-surface-2 py-1 pl-1 pr-3 text-xs">
                <span className="w-4 overflow-hidden rounded-full">
                  <Thumb n={{ label: n.title, img: n.poster, kind: "movie" }} className="rounded-none" />
                </span>
                <span className="text-muted">{periodDate(n.date, false)}</span> {n.title}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
