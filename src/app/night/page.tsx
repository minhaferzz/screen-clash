import Link from "next/link";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/group";
import { getActiveCycle, getNominees, monthLabel } from "@/lib/cycles";
import { posterUrl } from "@/lib/tmdb-images";
import { Nav } from "@/components/nav";
import { LiveRefresh } from "@/components/live-refresh";
import { MovieSearch } from "@/components/movie-search";
import { ActionButton } from "@/components/action-button";
import { markWatched, nominate, unlock, withdrawNomination } from "./actions";

const STATUS_LABEL = {
  nominating: "Nominations open",
  spinning: "Spinner in progress",
  scheduled: "Movie locked in",
  watched: "Watched",
} as const;

export default async function NightPage() {
  const membership = await requireMember();
  const { user, group, role } = membership;
  const cycle = await getActiveCycle(group.id);
  const nominees = await getNominees(cycle.id, group.id);
  const mine = nominees.filter((n) => n.nominatedById === user.id).length;
  const cap = group.nominationCap;
  const winner = cycle.winnerMovieId
    ? await db.query.movies.findFirst({ where: eq(schema.movies.id, cycle.winnerMovieId) })
    : null;
  const open = cycle.status === "nominating";
  const canNominate = open && mine < cap;

  return (
    <>
      <Nav membership={membership} />
      <main className="mx-auto w-full max-w-5xl space-y-10 px-6 py-10">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-sm uppercase tracking-widest text-muted">
              <LiveRefresh cycleId={cycle.id} /> {STATUS_LABEL[cycle.status]}
            </p>
            <h1 className="font-display text-6xl tracking-wide">{monthLabel(cycle.month)}</h1>
          </div>
          {cycle.status !== "scheduled" && (
            <div className="flex gap-3">
              <Link href="/night/lock" className="btn-ghost">
                Skip the wheel
              </Link>
              <Link href="/night/spin" className="btn-primary">
                🎡 To the spinner
              </Link>
            </div>
          )}
        </header>

        {cycle.status === "scheduled" && winner && (
          <section className="card flex flex-col gap-6 p-6 sm:flex-row">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={posterUrl(winner.posterPath, "w342") ?? "/poster-missing.svg"}
              alt=""
              className="aspect-[2/3] w-40 shrink-0 rounded-lg object-cover"
            />
            <div className="space-y-2">
              <p className="text-sm uppercase tracking-widest text-gold">We&apos;re watching</p>
              <h2 className="font-display text-5xl tracking-wide">
                <Link href={`/movies/${winner.id}`} className="hover:underline">
                  {winner.title}
                </Link>{" "}
                <span className="text-muted">{winner.year}</span>
              </h2>
              {cycle.watchDate && (
                <p>
                  {new Date(`${cycle.watchDate}T12:00:00`).toLocaleDateString("en-US", {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                  })}
                </p>
              )}
              {cycle.overrideReason && (
                <p className="text-sm text-muted">
                  Overrode the wheel: &ldquo;{cycle.overrideReason}&rdquo;
                </p>
              )}
              <div className="flex gap-3 pt-2">
                <ActionButton action={unlock.bind(null, cycle.id)} className="btn-ghost">
                  Change the pick
                </ActionButton>
                {role === "admin" && (
                  <ActionButton
                    action={markWatched.bind(null, cycle.id)}
                    className="btn-primary"
                    confirm="Mark as watched and start next month's round?"
                  >
                    ✓ We watched it
                  </ActionButton>
                )}
              </div>
            </div>
          </section>
        )}

        {canNominate && (
          <section>
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-3xl tracking-wide text-gold">Nominate a movie</h2>
              <p className="text-sm text-muted">
                You&apos;ve nominated {mine} of {cap}
              </p>
            </div>
            <div className="mt-4">
              <MovieSearch
                onPick={nominate.bind(null, cycle.id)}
                pickLabel="Nominate"
                pickingLabel="Nominating…"
                placeholder="Search for a movie to nominate…"
              />
            </div>
          </section>
        )}

        <section>
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-3xl tracking-wide text-gold">
              Nominees ({nominees.length})
            </h2>
            {open && !canNominate && (
              <p className="text-sm text-muted">
                You&apos;ve used all {cap} nominations. Withdraw one to swap it out.
              </p>
            )}
          </div>
          {nominees.length === 0 ? (
            <p className="mt-2 text-muted">No nominations yet. Be the first!</p>
          ) : (
            <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4 md:grid-cols-5">
              {nominees.map((n) => {
                const out = n.eliminatedRound !== null;
                // Your nomination from the last few seconds gets a brief highlight.
                const fresh = n.nominatedById === user.id && n.justAdded;
                return (
                  <li
                    key={n.nominationId}
                    className={`${out ? "opacity-40 grayscale" : ""} ${fresh ? "nominee-pop" : ""}`}
                  >
                    <Link href={`/movies/${n.movieId}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={posterUrl(n.posterPath, "w342") ?? "/poster-missing.svg"}
                        alt=""
                        className="aspect-[2/3] w-full rounded-lg object-cover"
                      />
                    </Link>
                    <p className="mt-1 truncate text-sm font-semibold">{n.title}</p>
                    <p className="text-xs text-muted">
                      {n.year} · by {n.nominatedBy}
                    </p>
                    {n.watchedIn && (
                      <p className="text-xs text-marquee">Already watched ({n.watchedIn})</p>
                    )}
                    {out && <p className="text-xs">Out in round {n.eliminatedRound}</p>}
                    {open && (n.nominatedById === user.id || role === "admin") && (
                      <ActionButton
                        action={withdrawNomination.bind(null, n.nominationId)}
                        className="text-xs text-muted underline"
                      >
                        Withdraw
                      </ActionButton>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {cycle.status === "spinning" && (
          <p className="text-sm text-muted">
            Nominations closed when the spinning started. Reset the spinner to reopen them.
          </p>
        )}
      </main>
    </>
  );
}
