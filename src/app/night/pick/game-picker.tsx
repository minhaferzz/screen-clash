"use client";

import { useState } from "react";
import {
  FAMILIES,
  SELECTOR_LIST,
  fitFor,
  gameNames,
  surprisePool,
  type Family,
} from "@/lib/selectors";
import { SelectorIcon } from "@/components/selector-icon";
import { StartChoosingButton } from "../start-choosing-button";
import { SurpriseMe } from "./surprise-me";

/**
 * "How are we picking tonight?": first the mood (leave it to chance, or decide together),
 * then a game from that family. The group's admin can set which mood it opens on.
 */
export function GamePicker({
  cycleId,
  nominees,
  defaultFamily,
  surpriseExcluded,
}: {
  cycleId: number;
  nominees: number;
  defaultFamily: Family | null;
  surpriseExcluded: string[];
}) {
  const [family, setFamily] = useState<Family | null>(defaultFamily);

  if (!family) {
    return (
      <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {(Object.keys(FAMILIES) as Family[]).map((f) => (
          <li key={f}>
            <button
              type="button"
              onClick={() => setFamily(f)}
              className="card flex h-full w-full flex-col items-start gap-2 p-5 text-left transition hover:border-gold/60 hover:bg-surface-2/60"
            >
              <span aria-hidden className="text-4xl">
                {FAMILIES[f].icon}
              </span>
              <span className="font-display text-3xl leading-none tracking-wide">
                {FAMILIES[f].name}
              </span>
              <span className="text-sm text-muted">{FAMILIES[f].blurb}</span>
              {/* What's behind this door, before you open it */}
              <span className="mt-auto pt-2 text-xs text-muted/80">
                {gameNames(SELECTOR_LIST.filter((g) => g.family === f))}
              </span>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  const games = SELECTOR_LIST.filter((s) => s.family === family);
  const pool = surprisePool(family, surpriseExcluded);
  return (
    <div className="mt-6 space-y-4">
      {/* Which kind of game: both shown, this one lit; tap the other to switch. */}
      <div
        role="tablist"
        aria-label="Kind of game"
        className="inline-flex rounded-lg border border-border bg-background p-1"
      >
        {(Object.keys(FAMILIES) as Family[]).map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={f === family}
            onClick={() => setFamily(f)}
            className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
              f === family
                ? "bg-surface-2 text-foreground shadow-sm"
                : "text-muted hover:text-foreground"
            }`}
          >
            {FAMILIES[f].icon} {FAMILIES[f].name}
          </button>
        ))}
      </div>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {games.map((g) => {
          const fit = fitFor(g, nominees);
          return (
            <li key={g.id}>
              {/* The whole card starts the game; its "Play" is a label, not a second button. */}
              <StartChoosingButton
                cycleId={cycleId}
                selector={g.id}
                confirm={false}
                disabled={nominees < 2}
                wrapperClassName="flex h-full flex-col"
                className={`group card flex h-full w-full flex-col gap-3 p-5 text-left transition hover:-translate-y-0.5 hover:border-gold/60 disabled:pointer-events-none disabled:opacity-50 ${
                  fit.crowded ? "opacity-70 hover:opacity-100" : ""
                }`}
              >
                <span className="flex items-center gap-3">
                  <SelectorIcon id={g.id} className="size-9 shrink-0 text-gold" />
                  <span>
                    <span className="block font-display text-3xl leading-none tracking-wide">
                      {g.name}
                    </span>
                    <span
                      className={`mt-1 inline-block text-xs ${
                        fit.crowded ? "rounded bg-gold/10 px-1.5 py-0.5 text-gold" : "text-muted"
                      }`}
                    >
                      {fit.text}
                    </span>
                  </span>
                </span>
                <span className="text-sm text-muted">{g.blurb}</span>
                <span className="btn-secondary mt-auto w-full group-hover:border-gold/50">
                  Play {g.name} →
                </span>
              </StartChoosingButton>
            </li>
          );
        })}
        {pool.length > 1 && (
          <li className={games.length % 2 === 0 ? "sm:col-span-2" : ""}>
            <SurpriseMe cycleId={cycleId} pool={pool} family={family} disabled={nominees < 2} />
          </li>
        )}
      </ul>
    </div>
  );
}
