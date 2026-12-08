"use client";

import { useOptimistic, useState, useTransition } from "react";
import type { NomineeKind } from "@/lib/awards-shared";
import { Thumb, PrimaryButton } from "../shared";
import { castBallot } from "../actions";

export type BallotNominee = { id: number; label: string; sub: string; img: string | null; kind: NomineeKind; userId: number | null };
type Cat = { id: number; name: string; nominees: BallotNominee[] };

export function BallotBoard({
  categories,
  skipped,
  mine,
}: {
  categories: Cat[];
  /** Categories nobody nominated in: no ballot */
  skipped: string[];
  mine: Record<number, number[]>;
}) {
  const [i, setI] = useState(() => Math.max(0, categories.findIndex((c) => !mine[c.id]?.length)));
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const [ranks, apply] = useOptimistic(mine, (state, c: { catId: number; ranked: number[] }) => ({
    ...state,
    [c.catId]: c.ranked,
  }));

  const cat = categories[i];
  if (!cat) return <p className="text-muted">Nothing made the ballot: nobody nominated anything.</p>;
  const mineHere = ranks[cat.id] ?? [];
  const done = categories.filter((c) => (ranks[c.id] ?? []).length > 0).length;

  const save = (ranked: number[]) => {
    setError(null);
    start(async () => {
      apply({ catId: cat.id, ranked });
      const out = await castBallot(cat.id, ranked);
      if (out.error) setError(out.error);
    });
  };
  const tap = (id: number) => save(mineHere.includes(id) ? mineHere.filter((x) => x !== id) : [...mineHere, id]);

  return (
    <section className="grid gap-6 lg:grid-cols-[15rem_1fr]">
      <nav className="flex gap-1 overflow-x-auto lg:flex-col" aria-label="Categories">
        {categories.map((c, j) => (
          <button
            key={c.id}
            onClick={() => (setI(j), setError(null))}
            aria-current={j === i ? "true" : undefined}
            className={`flex shrink-0 items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm ${
              j === i ? "bg-surface-2 text-foreground" : "text-muted hover:text-foreground"
            }`}
          >
            <span className="truncate">{c.name}</span>
            <span className="text-xs text-gold">{(ranks[c.id] ?? []).length ? "✓" : ""}</span>
          </button>
        ))}
      </nav>

      <div className="min-w-0 space-y-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted">
            Category {i + 1} of {categories.length} · {done} done
          </p>
          <h2 className="font-display text-4xl tracking-wide text-gold">{cat.name}</h2>
          <p className="text-sm text-muted">
            Tap in order of preference, favorite first. Rank as many as you like; tap again to take one back. Your
            ballot is secret and saves as you go.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
          {cat.nominees.map((n) => {
            const r = mineHere.indexOf(n.id);
            return (
              <button key={n.id} onClick={() => tap(n.id)} aria-pressed={r >= 0} className="relative text-left">
                <Thumb n={n} className={`w-full transition ${r >= 0 ? "ring-4 ring-gold" : "opacity-85 hover:opacity-100"}`} />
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

        {mineHere.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <ol className="flex flex-wrap gap-2">
              {mineHere.map((id, j) => (
                <li key={id} className="rounded-full bg-surface-2 px-3 py-1">
                  <span className="text-gold">{j + 1}.</span> {cat.nominees.find((n) => n.id === id)?.label}
                </li>
              ))}
            </ol>
            <button onClick={() => save([])} className="text-muted hover:text-marquee">
              Clear
            </button>
          </div>
        )}
        {error && <p className="text-sm text-marquee">{error}</p>}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-sm text-muted">
            {skipped.length > 0 && <>No nominations, so no award: {skipped.join(", ")}.</>}
          </p>
          <div className="flex gap-2">
            {i > 0 && (
              <button onClick={() => setI(i - 1)} className="rounded-md border border-border px-4 py-2 text-sm">
                ← Back
              </button>
            )}
            {i < categories.length - 1 && <PrimaryButton onClick={() => setI(i + 1)}>Next category →</PrimaryButton>}
          </div>
        </div>
      </div>
    </section>
  );
}
