"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { posterUrl } from "@/lib/tmdb-images";
import { MovieSearch, type SearchResult } from "@/components/movie-search";
import { lockIn } from "../actions";
import { unlockAudio } from "../spin/sfx";
import { effectiveIntensity, useShowSettings } from "../spin/show-settings";
import { queueOverruleReveal } from "../overrule-reveal";

type Option = {
  movieId: number;
  title: string;
  year: number | null;
  posterPath: string | null;
  backdropPath: string | null;
  nominatedBy: string;
  eliminatedRound: number | null;
};

type Pick = { kind: "nominee"; movieId: number } | { kind: "other"; result: SearchResult } | null;

export function LockInForm({
  cycleId,
  suggestedMovieId,
  nominees,
  initialDate,
  pickBadge,
  noun,
}: {
  /** The selector's label for its pick ("Wheel's pick") and its name in a sentence */
  pickBadge: string;
  noun: string;
  cycleId: number;
  suggestedMovieId: number | null;
  nominees: Option[];
  initialDate: string | null;
}) {
  const router = useRouter();
  const [pick, setPick] = useState<Pick>(
    suggestedMovieId ? { kind: "nominee", movieId: suggestedMovieId } : null,
  );
  const [reason, setReason] = useState("");
  const [date, setDate] = useState(initialDate ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const settings = useShowSettings();

  const overriding =
    pick !== null && !(pick.kind === "nominee" && pick.movieId === suggestedMovieId);

  // The selector's pick first, then survivors, then the eliminated (last out first).
  const rank = (n: Option) =>
    n.movieId === suggestedMovieId ? -1 : n.eliminatedRound === null ? 0 : 1000 - n.eliminatedRound;
  const sorted = [...nominees].sort((a, b) => rank(a) - rank(b));

  function submit() {
    if (!pick) return;
    setError(null);
    unlockAudio();
    // Overruling the selector earns its own winner reveal, shown on the round page.
    const n = pick.kind === "nominee" ? nominees.find((x) => x.movieId === pick.movieId) : null;
    queueOverruleReveal(
      !overriding || effectiveIntensity(settings) === "chill"
        ? null
        : n
          ? { ...n }
          : pick.kind === "other"
            ? {
                movieId: 0,
                title: pick.result.title,
                year: pick.result.year,
                posterPath: pick.result.posterPath,
                backdropPath: null,
                nominatedBy: "an objection",
              }
            : null,
    );
    start(async () => {
      const out = await lockIn(
        cycleId,
        pick.kind === "nominee" ? { movieId: pick.movieId } : { tmdbId: pick.result.tmdbId },
        reason,
        date,
      );
      if (out.error) {
        queueOverruleReveal(null);
        return setError(out.error);
      }
      router.push("/night");
    });
  }

  return (
    <div className="mt-8 space-y-8">
      {nominees.length > 0 && (
        <section>
          <h2 className="font-display text-2xl tracking-wide text-gold">
            This round&apos;s nominees
          </h2>
          <ul className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5">
            {sorted.map((n) => {
              const selected = pick?.kind === "nominee" && pick.movieId === n.movieId;
              return (
                <li key={n.movieId}>
                  <button
                    type="button"
                    onClick={() => setPick({ kind: "nominee", movieId: n.movieId })}
                    className={`w-full rounded-lg p-1 text-left transition ${
                      selected ? "bg-gold text-black" : "hover:bg-surface-2"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={posterUrl(n.posterPath, "w185") ?? "/poster-missing.svg"}
                      alt=""
                      className={`aspect-[2/3] w-full rounded object-cover ${
                        n.eliminatedRound !== null && !selected ? "opacity-50 grayscale" : ""
                      }`}
                    />
                    <p className="mt-1 truncate text-xs font-semibold">{n.title}</p>
                    <p className={`text-xs ${selected ? "" : "text-muted"}`}>
                      {n.movieId === suggestedMovieId
                        ? pickBadge
                        : n.eliminatedRound !== null
                          ? `Out in round ${n.eliminatedRound}`
                          : "Still in"}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section>
        <h2 className="font-display text-2xl tracking-wide text-gold">…or something else</h2>
        {pick?.kind === "other" ? (
          <div className="card mt-3 flex items-center gap-3 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={posterUrl(pick.result.posterPath, "w92") ?? "/poster-missing.svg"}
              alt=""
              className="aspect-[2/3] w-12 rounded object-cover"
            />
            <p className="flex-1 font-semibold">
              {pick.result.title} <span className="font-normal text-muted">{pick.result.year}</span>
            </p>
            <button
              type="button"
              className="text-sm text-muted underline"
              onClick={() => setPick(null)}
            >
              Clear
            </button>
          </div>
        ) : (
          <div className="mt-3">
            <MovieSearch
              onPick={(_, result) => setPick({ kind: "other", result })}
              pickLabel="Choose this"
              placeholder="Search any movie…"
            />
          </div>
        )}
      </section>

      <section className="card grid gap-4 p-5 sm:grid-cols-2">
        <label className="block space-y-1">
          <span className="text-sm text-muted">Movie night date (optional)</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="input w-full [color-scheme:dark]"
          />
        </label>
        {overriding && (
          <label className="block space-y-1">
            <span className="text-sm text-muted">Why overrule {noun}? (optional)</span>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={200}
              placeholder="Everyone's already seen it…"
              className="input w-full"
            />
          </label>
        )}
      </section>

      <div className="flex items-center gap-4">
        <button
          className="btn-primary px-8 py-3 text-lg"
          disabled={!pick || pending}
          onClick={submit}
        >
          {pending ? "Locking in…" : "🔒 Lock it in"}
        </button>
        {error && <p className="text-sm text-marquee">{error}</p>}
      </div>
    </div>
  );
}
