import Link from "next/link";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Membership } from "@/lib/group";
import { getActiveCycle, getNominees } from "@/lib/cycles";
import { nightTitle } from "@/lib/night-dates";
import { posterUrl } from "@/lib/tmdb-images";
import { WheelIcon } from "@/components/wheel-icon";
import { selectorOf } from "@/lib/selectors";

/** Poster tiles in the row; when there are more, the last tile becomes "+N". */
const TILES = 6;

/**
 * The home page's answer to "what's happening next?": the next movie night's date, where
 * the round stands, and the one thing to do about it. This Round has the full detail.
 */
export async function NextNightCard({ membership }: { membership: Membership }) {
  const { user, group } = membership;
  const cycle = await getActiveCycle(group.id);
  const nominees = await getNominees(cycle.id, group.id);
  const winner =
    cycle.status === "scheduled" && cycle.winnerMovieId
      ? await db.query.movies.findFirst({ where: eq(schema.movies.id, cycle.winnerMovieId) })
      : null;

  const mine = nominees.filter((n) => n.nominatedById === user.id).length;
  const cap = group.nominationCap;
  const remaining = nominees.filter((n) => n.eliminatedRound === null);
  const selector = selectorOf(cycle);
  const wheelPick = cycle.status === "choosing" && remaining.length === 1 ? remaining[0] : null;

  // Status line, the sentence under the date, the posters to show, and the next step.
  let status: { label: string; tone: string };
  let summary: React.ReactNode;
  let posters = nominees;
  let next: { href: string; label: React.ReactNode };

  if (winner) {
    status = { label: "Locked in", tone: "text-gold" };
    summary = null;
    posters = [];
    next = { href: "/night", label: "See the round →" };
  } else if (cycle.status === "choosing") {
    posters = remaining;
    if (wheelPick) {
      status = { label: selector.chosen, tone: "text-gold" };
      summary = (
        <>
          It came down to <span className="text-foreground">{wheelPick.title}</span>. Waiting for
          someone to lock it in.
        </>
      );
      next = { href: "/night/lock", label: "Lock it in →" };
    } else {
      status = { label: selector.running, tone: "text-gold" };
      summary = `${selector.name} · ${remaining.length} of ${nominees.length} left`;
      next = {
        href: selector.href,
        label: (
          <>
            {selector.id === "wheel" && <WheelIcon />} {selector.goLabel}
          </>
        ),
      };
    }
  } else {
    status = { label: "Nominations open", tone: "text-emerald-300" };
    summary =
      nominees.length === 0
        ? "Nobody has nominated anything yet. Be the first."
        : `${nominees.length} nominated · you've used ${mine} of ${cap}`;
    next =
      mine < cap
        ? { href: "/night#nominate", label: "Nominate a movie →" }
        : { href: "/night", label: "See the round →" };
  }

  const overflow = posters.length > TILES;

  // Phones: one column, in reading order (about the night, what's in it, the next step).
  // md and up: two columns, the night and its next step on the left, posters on the right.
  return (
    <section className="card grid gap-4 p-4 sm:p-5 md:grid-cols-[minmax(0,1fr)_auto] md:gap-x-8">
      <div className="min-w-0 md:col-start-1 md:row-start-1">
        <p className={`text-xs font-semibold uppercase tracking-[0.2em] ${status.tone}`}>
          {status.label}
        </p>
        <h2 className="mt-1 font-display text-3xl leading-none tracking-wide sm:text-4xl">
          <Link href="/night" className="hover:underline">
            {nightTitle(cycle.watchDate)}
          </Link>
        </h2>
        {summary && <p className="mt-1.5 text-sm text-muted">{summary}</p>}
      </div>

      {winner && (
        <Link
          href={`/movies/${winner.id}`}
          className="flex min-w-0 items-center gap-4 rounded-lg bg-surface-2/60 p-3 transition hover:bg-surface-2 md:col-start-2 md:row-span-2 md:row-start-1 md:w-80 md:self-center"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={posterUrl(winner.posterPath, "w185") ?? "/poster-missing.svg"}
            alt=""
            className="aspect-[2/3] w-16 shrink-0 rounded object-cover shadow-lg shadow-black"
          />
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-[0.2em] text-gold">We&apos;re watching</p>
            <p className="truncate font-display text-2xl leading-tight tracking-wide sm:text-3xl">
              {winner.title} <span className="text-muted">{winner.year}</span>
            </p>
          </div>
        </Link>
      )}

      {posters.length > 0 && (
        // A grid, not a row of fixed widths: the tiles shrink to fit narrow phones.
        <ul className="grid max-w-sm grid-cols-6 gap-2 md:col-start-2 md:row-span-2 md:row-start-1 md:w-[26rem] md:max-w-none md:self-center">
          {posters.slice(0, overflow ? TILES - 1 : TILES).map((n) => (
            <li key={n.movieId}>
              <Link href={`/movies/${n.movieId}`} title={`${n.title} · ${n.nominatedBy}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={posterUrl(n.posterPath, "w185") ?? "/poster-missing.svg"}
                  alt={n.title}
                  className="aspect-[2/3] w-full rounded object-cover shadow-md shadow-black transition hover:brightness-110"
                />
              </Link>
            </li>
          ))}
          {overflow && (
            <li>
              <Link
                href="/night"
                className="flex aspect-[2/3] items-center justify-center rounded bg-surface-2 text-sm text-muted transition hover:text-foreground"
              >
                +{posters.length - (TILES - 1)}
              </Link>
            </li>
          )}
        </ul>
      )}

      <Link
        href={next.href}
        className="btn-primary inline-flex w-full items-center gap-2 whitespace-nowrap sm:w-auto sm:justify-self-start md:col-start-1 md:row-start-2 md:self-end"
      >
        {next.label}
      </Link>
    </section>
  );
}
