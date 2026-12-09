"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { FAMILIES, SELECTORS, SELECTOR_LIST, type Family, type SelectorId } from "@/lib/selectors";
import { SelectorIcon } from "@/components/selector-icon";
import { LINEUP_SIZES, sampleLineup, type LineupSize } from "./sample";

// Shuffled when it starts (doors, bracket, the wheel's draws): browser only, so the
// server's render can't disagree with it.
const PracticeGame = dynamic(() => import("./practice-game").then((m) => m.PracticeGame), {
  ssr: false,
  loading: () => <p className="mt-10 text-center text-sm text-muted">Setting up the lineup…</p>,
});

/** The games to choose from, by kind, and the chosen one playing below. */
export function GamesShowcase({ initial }: { initial: SelectorId }) {
  const [selected, setSelected] = useState<SelectorId>(initial);
  const [size, setSize] = useState<LineupSize>(6);
  /** Bumped by New round, to throw the practice round away. */
  const [run, setRun] = useState(0);
  const game = SELECTORS[selected];

  function choose(id: SelectorId) {
    setSelected(id);
    // Shareable: /games?game=race opens on the race.
    const url = new URL(window.location.href);
    url.searchParams.set("game", id);
    window.history.replaceState(null, "", url);
  }

  return (
    <div className="mt-8 space-y-8">
      <div className="grid gap-6 md:grid-cols-2">
        {(Object.keys(FAMILIES) as Family[]).map((f) => (
          <section key={f} aria-labelledby={`family-${f}`}>
            <h2 id={`family-${f}`} className="text-sm text-muted">
              <span aria-hidden>{FAMILIES[f].icon}</span> {FAMILIES[f].name}
              <span className="hidden sm:inline"> · {FAMILIES[f].blurb}</span>
            </h2>
            <ul className="mt-2 grid grid-cols-2 gap-2">
              {SELECTOR_LIST.filter((g) => g.family === f).map((g) => {
                const on = g.id === selected;
                return (
                  <li key={g.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => choose(g.id)}
                      className={`card flex h-full w-full items-center gap-2.5 px-3 py-3 text-left transition ${
                        on
                          ? "border-gold/70 bg-surface-2"
                          : "hover:-translate-y-0.5 hover:border-gold/40"
                      }`}
                    >
                      <SelectorIcon
                        id={g.id}
                        className={`size-7 shrink-0 ${on ? "text-gold" : "text-muted"}`}
                      />
                      <span className="font-display text-xl leading-none tracking-wide sm:text-2xl">
                        {g.name}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <section aria-labelledby="playing" className="border-t border-border pt-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <h2
              id="playing"
              className="flex items-center gap-3 font-display text-3xl leading-none tracking-wide sm:text-4xl"
            >
              <SelectorIcon id={game.id} className="size-8 text-gold" />
              {game.name}
              <span className="rounded bg-gold/10 px-2 py-1 font-sans text-xs tracking-normal text-gold">
                Practice
              </span>
            </h2>
            <p className="mt-2 text-sm text-muted">{game.blurb}</p>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <div
              role="radiogroup"
              aria-label="Movies in the lineup"
              className="flex rounded-lg border border-border bg-background p-1"
            >
              {LINEUP_SIZES.map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={n === size}
                  onClick={() => setSize(n)}
                  className={`rounded-md px-3 py-1.5 transition-colors ${
                    n === size ? "bg-surface-2 text-foreground" : "text-muted hover:text-foreground"
                  }`}
                >
                  {n} movies
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn-secondary px-3 py-2"
              onClick={() => setRun((r) => r + 1)}
            >
              ⟲ New round
            </button>
          </div>
        </div>

        <PracticeGame
          key={`${selected}:${size}:${run}`}
          selector={selected}
          lineup={sampleLineup(size)}
        />
      </section>
    </div>
  );
}
