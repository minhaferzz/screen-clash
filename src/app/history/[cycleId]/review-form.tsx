"use client";

import { useState, useTransition } from "react";
import { saveReview } from "../actions";

const SCORES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function ReviewForm({
  cycleId,
  cast,
  initial,
}: {
  cycleId: number;
  cast: { id: number; label: string }[];
  initial: { rating: number | null; notes: string; favPersonId: number | null; favQuote: string };
}) {
  const [rating, setRating] = useState<number | null>(initial.rating);
  const [hover, setHover] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const shown = hover ?? rating;

  return (
    <form
      className="mt-4 space-y-5"
      action={(fd) => {
        setError(null);
        setSaved(false);
        start(async () => {
          const out = await saveReview(cycleId, fd);
          if (out.error) setError(out.error);
          else setSaved(true);
        });
      }}
    >
      <div>
        <div className="flex items-end justify-between">
          <span className="text-sm text-muted">Your score</span>
          <span className="font-display text-3xl leading-none text-gold sm:text-4xl">
            {shown ?? "–"}
            <span className="text-lg text-muted">/10</span>
          </span>
        </div>
        <input type="hidden" name="rating" value={rating ?? ""} />
        <div className="mt-2 flex gap-1" onMouseLeave={() => setHover(null)}>
          {SCORES.map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`${n} out of 10`}
              aria-pressed={rating === n}
              onMouseEnter={() => setHover(n)}
              onClick={() => setRating(rating === n ? null : n)}
              className={`h-10 flex-1 rounded-md text-sm font-semibold transition ${
                shown !== null && n <= shown
                  ? "bg-gold text-black"
                  : "bg-surface-2 text-muted hover:bg-border"
              }`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      <label className="block space-y-1">
        <span className="text-sm text-muted">Notes</span>
        <textarea
          name="notes"
          defaultValue={initial.notes}
          rows={4}
          maxLength={2000}
          placeholder="What worked, what didn't, hot takes…"
          className="input w-full resize-y"
        />
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-1">
          <span className="text-sm text-muted">Favorite performance</span>
          <select
            name="favPersonId"
            defaultValue={initial.favPersonId ?? ""}
            className="input select w-full"
          >
            <option value="">—</option>
            {cast.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-sm text-muted">Favorite quote</span>
          <input
            name="favQuote"
            defaultValue={initial.favQuote}
            maxLength={300}
            placeholder="The line we'll be quoting for weeks"
            className="input w-full"
          />
        </label>
      </div>

      <div className="flex items-center gap-4">
        <button className="btn-primary" disabled={pending}>
          {pending ? "Saving…" : initial.rating !== null ? "Update review" : "Save review"}
        </button>
        {saved && <span className="text-sm text-emerald-400">Saved ✓</span>}
        {error && <span className="text-sm text-marquee">{error}</span>}
      </div>
    </form>
  );
}
