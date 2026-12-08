import Link from "next/link";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/group";
import { getActiveCycle, getNominees } from "@/lib/cycles";
import { posterUrl } from "@/lib/tmdb-images";
import { Nav } from "@/components/nav";
import { LiveRefresh } from "@/components/live-refresh";
import { MovieSearch } from "@/components/movie-search";
import { NightDate } from "./night-date";
import { OverruleReveal } from "./overrule-reveal";
import { ActionButton } from "@/components/action-button";
import { markWatched, nominate, unlock, withdrawNomination } from "./actions";
import { WheelIcon } from "@/components/wheel-icon";

type Nominee = Awaited<ReturnType<typeof getNominees>>[number];

export default async function NightPage() {
  const membership = await requireMember();
  const { user, group, role } = membership;
  const cycle = await getActiveCycle(group.id);
  const nominees = await getNominees(cycle.id, group.id);
  const myNominees = nominees.filter((n) => n.nominatedById === user.id);
  const mine = myNominees.length;
  const cap = group.nominationCap;
  const winner = cycle.winnerMovieId
    ? await db.query.movies.findFirst({ where: eq(schema.movies.id, cycle.winnerMovieId) })
    : null;
  const open = cycle.status === "nominating";
  const canNominate = open && mine < cap;

  // Still on the wheel first, then knocked out (latest first).
  const remaining = nominees.filter((n) => n.eliminatedRound === null);
  const knockedOut = nominees
    .filter((n) => n.eliminatedRound !== null)
    .sort((a, b) => b.eliminatedRound! - a.eliminatedRound!);
  /** The wheel has narrowed it to one, but nobody has locked it in yet. */
  const wheelPick = cycle.status === "spinning" && remaining.length === 1 ? remaining[0] : null;

  const status =
    cycle.status === "nominating"
      ? { label: "Nominations open", tone: "text-emerald-300" }
      : cycle.status === "spinning"
        ? wheelPick
          ? { label: "The wheel has chosen", tone: "text-gold" }
          : { label: "Spinning", tone: "text-gold" }
        : { label: "Locked in", tone: "text-gold" };

  return (
    <>
      <Nav membership={membership} />
      <OverruleReveal />
      <main className="mx-auto w-full max-w-5xl space-y-8 px-4 py-6 sm:space-y-10 sm:px-6 sm:py-10">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p
              className={`flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] ${status.tone}`}
            >
              <LiveRefresh cycleId={cycle.id} /> {status.label}
            </p>
            <NightDate cycleId={cycle.id} date={cycle.watchDate} />
          </div>
          {cycle.status !== "scheduled" && (
            <div className="flex shrink-0 gap-2 sm:gap-3">
              <Link href="/night/lock" className="btn-ghost flex-1 sm:flex-none">
                {wheelPick ? "Pick something else" : "Skip the wheel"}
              </Link>
              {wheelPick ? (
                <Link href="/night/lock" className="btn-primary flex-1 sm:flex-none">
                  Lock it in →
                </Link>
              ) : (
                <Link
                  href="/night/spin"
                  className="btn-primary inline-flex flex-1 items-center justify-center gap-2 sm:flex-none"
                >
                  <WheelIcon />{" "}
                  {cycle.status === "spinning" ? "Back to the spinner" : "To the spinner"}
                </Link>
              )}
            </div>
          )}
        </header>

        {cycle.status === "scheduled" && winner && (
          <section className="card flex flex-col gap-5 p-5 sm:flex-row sm:p-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={posterUrl(winner.posterPath, "w342") ?? "/poster-missing.svg"}
              alt=""
              className="aspect-[2/3] w-32 shrink-0 rounded-lg object-cover shadow-lg shadow-black sm:w-40"
            />
            <div className="flex min-w-0 flex-col gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">
                We&apos;re watching
              </p>
              <h2 className="font-display text-4xl leading-none tracking-wide sm:text-5xl">
                <Link href={`/movies/${winner.id}`} className="hover:underline">
                  {winner.title}
                </Link>{" "}
                <span className="text-muted">{winner.year}</span>
              </h2>
              {cycle.overrideReason && (
                <p className="text-sm text-muted">
                  Overruled the wheel: &ldquo;{cycle.overrideReason}&rdquo;
                </p>
              )}
              <div className="mt-auto flex flex-wrap gap-3 pt-3">
                {role === "admin" && (
                  <ActionButton
                    action={markWatched.bind(null, cycle.id)}
                    className="btn-primary"
                    confirm="Mark as watched and open the next round?"
                  >
                    ✓ We watched it
                  </ActionButton>
                )}
                <ActionButton action={unlock.bind(null, cycle.id)} className="btn-ghost">
                  Change the pick
                </ActionButton>
              </div>
            </div>
          </section>
        )}

        {canNominate && (
          <section id="nominate" className="scroll-mt-6 space-y-3">
            <SectionHeading
              title="Nominate a movie"
              aside={
                <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs text-muted">
                  {mine} of {cap} used
                </span>
              }
            />
            <MovieSearch
              onPick={nominate.bind(null, cycle.id)}
              pickLabel="Nominate"
              pickingLabel="Nominating…"
              placeholder="Search for a movie to nominate…"
            />
          </section>
        )}

        {open && !canNominate && (
          <section className="card space-y-4 p-4 sm:p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl tracking-wide text-gold">
                  You&apos;re all set
                </h2>
                <p className="text-sm text-muted">
                  Want to swap one? Withdraw it and you can nominate something else.
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-surface-2 px-2.5 py-1 text-xs text-muted">
                {mine} of {cap} used
              </span>
            </div>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {myNominees.map((n) => (
                <li
                  key={n.nominationId}
                  className="flex min-w-0 items-center gap-3 rounded-lg bg-surface-2 p-2 pr-3"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={posterUrl(n.posterPath, "w185") ?? "/poster-missing.svg"}
                    alt=""
                    className="aspect-[2/3] w-10 shrink-0 rounded object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold" title={n.title}>
                      {n.title}
                    </p>
                    <p className="text-xs text-muted">{n.year}</p>
                  </div>
                  <ActionButton
                    action={withdrawNomination.bind(null, n.nominationId)}
                    className="btn-ghost shrink-0 px-3 py-1 text-xs hover:border-marquee hover:text-marquee"
                  >
                    Withdraw
                  </ActionButton>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="space-y-3">
          <SectionHeading
            title="Nominees"
            aside={
              nominees.length > 0 && (
                <span className="text-sm text-muted">
                  {cycle.status === "spinning"
                    ? `${remaining.length} of ${nominees.length} left`
                    : `${nominees.length} nominated`}
                </span>
              )
            }
          />
          {cycle.status === "spinning" && (
            <p className="text-sm text-muted">
              Nominations closed when the spinning started. Reset the spinner to reopen them.
            </p>
          )}
          {nominees.length === 0 ? (
            <div className="card px-6 py-10 text-center text-muted">
              No nominations yet. Be the first!
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4 md:grid-cols-5">
              {[...remaining, ...knockedOut].map((n) => (
                <NomineeCard
                  key={n.nominationId}
                  n={n}
                  isWheelPick={n === wheelPick}
                  // Your nomination from the last few seconds gets a brief highlight.
                  fresh={n.nominatedById === user.id && n.justAdded}
                  canWithdraw={open && (n.nominatedById === user.id || role === "admin")}
                />
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}

function SectionHeading({ title, aside }: { title: string; aside?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <h2 className="font-display text-2xl tracking-wide text-gold sm:text-3xl">{title}</h2>
      {aside}
    </div>
  );
}

function NomineeCard({
  n,
  isWheelPick,
  fresh,
  canWithdraw,
}: {
  n: Nominee;
  isWheelPick: boolean;
  fresh: boolean;
  canWithdraw: boolean;
}) {
  const out = n.eliminatedRound !== null;
  return (
    <li className={`min-w-0 ${fresh ? "nominee-pop" : ""}`}>
      <Link href={`/movies/${n.movieId}`} className="group relative block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={posterUrl(n.posterPath, "w342") ?? "/poster-missing.svg"}
          alt=""
          className={`aspect-[2/3] w-full rounded-lg object-cover transition group-hover:brightness-110 ${
            out ? "opacity-40 grayscale" : ""
          } ${isWheelPick ? "ring-2 ring-gold ring-offset-2 ring-offset-background" : ""}`}
        />
        <div className="absolute inset-x-2 top-2 flex flex-wrap gap-1">
          {out && <Badge className="bg-black/80 text-muted">Out · round {n.eliminatedRound}</Badge>}
          {isWheelPick && <Badge className="bg-gold text-black">🎡 Wheel&apos;s pick</Badge>}
          {n.watchedIn && <Badge className="bg-marquee/90 text-white">Seen {n.watchedIn}</Badge>}
        </div>
      </Link>
      <p
        className={`mt-2 truncate text-sm font-semibold ${out ? "text-muted" : ""}`}
        title={n.title}
      >
        {n.title}
      </p>
      <div className="flex items-baseline justify-between gap-2 text-xs text-muted">
        <span className="truncate">
          {n.year} · {n.nominatedBy}
        </span>
        {canWithdraw && (
          <ActionButton
            action={withdrawNomination.bind(null, n.nominationId)}
            className="shrink-0 hover:text-marquee"
          >
            Withdraw
          </ActionButton>
        )}
      </div>
    </li>
  );
}

function Badge({ children, className }: { children: React.ReactNode; className: string }) {
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide shadow ${className}`}
    >
      {children}
    </span>
  );
}
