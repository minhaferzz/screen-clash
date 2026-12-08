import { posterUrl } from "@/lib/tmdb-images";
import { roundCount, roundName, type BracketMatchup } from "@/lib/bracket-shared";
import type { StageMovie } from "../spin/stage";

/**
 * The whole bracket, a column per round: how each movie got through, who picked each
 * winner, and what's still to come. Scrolls sideways on phones.
 */
export function BracketView({
  matchups,
  movies,
  currentId,
}: {
  matchups: BracketMatchup[];
  movies: Map<number, StageMovie>;
  currentId: number | null;
}) {
  const rounds = roundCount(matchups);
  const first = matchups.filter((m) => m.round === 1).length;

  return (
    <section className="card min-w-0 p-4">
      <h2 className="font-display text-xl tracking-wider text-gold">The bracket</h2>
      <div className="-mx-4 mt-3 overflow-x-auto px-4 pb-1">
        <ol className="flex min-w-max gap-4">
          {Array.from({ length: rounds }, (_, i) => i + 1).map((round) => {
            const count = first / 2 ** (round - 1);
            return (
              <li key={round} className="w-44 shrink-0">
                <p className="mb-2 text-xs uppercase tracking-widest text-muted">
                  {roundName(round, rounds)}
                </p>
                <ul className="flex h-[calc(100%-1.5rem)] flex-col justify-around gap-2">
                  {Array.from({ length: count }, (_, slot) => {
                    const m = matchups.find((x) => x.round === round && x.slot === slot);
                    return (
                      <li key={slot}>
                        {m ? (
                          <MatchupBox m={m} movies={movies} current={m.id === currentId} />
                        ) : (
                          <div className="rounded-md border border-dashed border-border px-2 py-3 text-center text-xs text-muted">
                            To be decided
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

function MatchupBox({
  m,
  movies,
  current,
}: {
  m: BracketMatchup;
  movies: Map<number, StageMovie>;
  current: boolean;
}) {
  const pass = m.b === null;
  return (
    <div
      className={`rounded-md border bg-surface-2/60 p-1 ${current ? "border-gold" : "border-border"}`}
    >
      {[m.a, m.b].map((id, i) =>
        id === null ? null : <Entry key={i} movie={movies.get(id)} state={stateOf(m, id)} />,
      )}
      <p className="px-1 pt-0.5 text-[10px] text-muted">
        {pass ? "Free pass" : current ? "Up now" : m.decidedBy ? `Picked by ${m.decidedBy}` : " "}
      </p>
    </div>
  );
}

function stateOf(m: BracketMatchup, id: number) {
  if (m.winner === null) return "open" as const;
  return m.winner === id ? ("won" as const) : ("lost" as const);
}

function Entry({ movie, state }: { movie?: StageMovie; state: "open" | "won" | "lost" }) {
  if (!movie) return null;
  return (
    <div className="flex min-w-0 items-center gap-2 rounded px-1 py-0.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={posterUrl(movie.posterPath, "w185") ?? "/poster-missing.svg"}
        alt=""
        className={`aspect-[2/3] w-6 shrink-0 rounded-sm object-cover ${state === "lost" ? "opacity-40 grayscale" : ""}`}
      />
      <span
        title={movie.title}
        className={`min-w-0 truncate text-xs ${
          state === "won"
            ? "font-semibold text-gold"
            : state === "lost"
              ? "text-muted line-through decoration-marquee/60"
              : ""
        }`}
      >
        {movie.title}
      </span>
    </div>
  );
}
