import Link from "next/link";
import { eq } from "drizzle-orm";
import { Avatar } from "@/components/avatar";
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
import { markWatched, nominate, resetRound, unlock, withdrawNomination } from "./actions";
import { MyNominations } from "./my-nominations";
import { SelectorIcon } from "@/components/selector-icon";
import { selectorOf } from "@/lib/selectors";
import { nightHasCome } from "@/lib/night-dates";
import {
  getQualityProfiles,
  getRadarrStatuses,
  type QualityProfile,
  type RadarrStatus,
} from "@/lib/radarr";
import { RadarrButton } from "@/components/radarr-button";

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
  const selector = selectorOf(cycle);
  const choosing = cycle.status === "choosing";
  /** The selector has narrowed it to one, but nobody has locked it in yet. */
  const wheelPick = choosing && remaining.length === 1 ? remaining[0] : null;
  // What Radarr has of each nominee: marked on the posters, counted in the heading.
  const radarr = await getRadarrStatuses(nominees.map((n) => n.tmdbId));
  const onServer = remaining.filter((n) => radarr.get(n.tmdbId)?.state === "downloaded").length;
  const radarrOn = !["off", "error"].includes(radarr.get(nominees[0]?.tmdbId)?.state ?? "off");
  // Admins can send what Radarr doesn't have yet from the poster, picking a quality.
  const canDownload = role === "admin" && radarrOn;
  const qualities = canDownload ? await getQualityProfiles().catch(() => null) : null;

  const status =
    cycle.status === "nominating"
      ? { label: "Nominations open", tone: "text-emerald-300" }
      : choosing
        ? wheelPick
          ? { label: selector.chosen, tone: "text-gold" }
          : { label: selector.running, tone: "text-gold" }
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
              <Link href="/night/lock" className="btn-secondary flex-1 sm:flex-none">
                {wheelPick ? "Pick something else" : "Just pick one"}
              </Link>
              {wheelPick ? (
                <Link href="/night/lock" className="btn-primary flex-1 sm:flex-none">
                  Lock it in →
                </Link>
              ) : choosing ? (
                <Link
                  href={selector.href}
                  className="btn-primary inline-flex flex-1 items-center justify-center gap-2 sm:flex-none"
                >
                  <SelectorIcon id={selector.id} /> {selector.goLabel}
                </Link>
              ) : (
                <Link
                  href="/night/pick"
                  aria-disabled={nominees.length < 2}
                  className={`btn-primary inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap sm:flex-none ${
                    nominees.length < 2 ? "pointer-events-none opacity-50" : ""
                  }`}
                >
                  <span className="sm:hidden">Close &amp; pick →</span>
                  <span className="hidden sm:inline">Close nominations →</span>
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
                  Overruled {selector.noun}: &ldquo;{cycle.overrideReason}&rdquo;
                </p>
              )}
              <div className="mt-auto flex flex-wrap gap-3 pt-3">
                {(role === "admin" || nightHasCome(cycle.watchDate)) && (
                  <ActionButton
                    action={markWatched.bind(null, cycle.id)}
                    className="btn-primary"
                    confirm="Mark as watched and open the next round?"
                  >
                    ✓ We watched it
                  </ActionButton>
                )}
                <ActionButton action={unlock.bind(null, cycle.id)} className="btn-secondary">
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
            {mine > 0 && <MyNominations nominees={myNominees} />}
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
            <MyNominations nominees={myNominees} />
          </section>
        )}

        <section className="space-y-3">
          <SectionHeading
            title="Nominees"
            aside={
              nominees.length > 0 && (
                <span className="text-sm text-muted">
                  {choosing
                    ? `${remaining.length} of ${nominees.length} left`
                    : `${nominees.length} nominated`}
                  {radarrOn && ` · ${onServer} on the server`}
                </span>
              )
            }
          />
          {choosing && (
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-muted">
              <p>Nominations are closed.</p>
              <ActionButton
                action={resetRound.bind(null, cycle.id)}
                className="underline hover:text-foreground"
                confirm="Put every movie back in and reopen nominations?"
              >
                Reopen them
              </ActionButton>
            </div>
          )}
          {open && nominees.length < 2 && nominees.length > 0 && (
            <p className="text-sm text-muted">One more nomination and the show can start.</p>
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
                  pickBadge={n === wheelPick ? selector.pickBadge : null}
                  // Your nomination from the last few seconds gets a brief highlight.
                  fresh={n.nominatedById === user.id && n.justAdded}
                  // Your own are withdrawn from your list above; admins can pull anyone else's here.
                  adminWithdraw={open && role === "admin" && n.nominatedById !== user.id}
                  radarr={radarr.get(n.tmdbId)}
                  qualities={qualities}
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
  pickBadge,
  fresh,
  adminWithdraw,
  radarr,
  qualities,
}: {
  n: Nominee;
  /** Set on the one movie the selector has left */
  pickBadge: string | null;
  fresh: boolean;
  adminWithdraw: boolean;
  /** What Radarr has of it, shown in the poster's bottom-left corner */
  radarr: RadarrStatus | undefined;
  /** Radarr's quality profiles, for admins: a download button on movies it doesn't have yet */
  qualities: { profiles: QualityProfile[]; defaultId: number | null } | null;
}) {
  const out = n.eliminatedRound !== null;
  const again = radarr?.state === "wanted" || radarr?.state === "unmonitored";
  const download = qualities && !out && (radarr?.state === "missing" || again);
  return (
    <li className={`min-w-0 ${fresh ? "nominee-pop" : ""}`}>
      <div className="relative">
        <Link href={`/movies/${n.movieId}`} className="group relative block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={posterUrl(n.posterPath, "w342") ?? "/poster-missing.svg"}
            alt=""
            className={`aspect-[2/3] w-full rounded-lg object-cover transition group-hover:brightness-110 ${
              out ? "opacity-40 grayscale" : ""
            } ${pickBadge ? "ring-2 ring-gold ring-offset-2 ring-offset-background" : ""}`}
          />
          <div
            className={`absolute left-2 top-2 flex flex-wrap gap-1 ${adminWithdraw ? "right-10" : "right-2"}`}
          >
            {out && (
              <Badge className="bg-black/80 text-muted">Out · round {n.eliminatedRound}</Badge>
            )}
            {pickBadge && <Badge className="bg-gold text-black">{pickBadge}</Badge>}
            {n.watchedIn && <Badge className="bg-marquee/90 text-white">Seen {n.watchedIn}</Badge>}
          </div>
          <ServerMark status={radarr} />
          {/* Who nominated it, signed in the poster's corner */}
          <span className="absolute bottom-2 right-2" title={`Nominated by ${n.nominatedBy}`}>
            <Avatar
              userId={n.nominatedById}
              name={n.nominatedBy}
              url={n.nominatedByAvatar}
              size="sm"
              className="shadow-md shadow-black/60 ring-2 ring-black/50"
            />
            <span className="sr-only">Nominated by {n.nominatedBy}</span>
          </span>
        </Link>
        {adminWithdraw && (
          <ActionButton
            action={withdrawNomination.bind(null, n.nominationId)}
            confirm={`Withdraw ${n.nominatedBy}'s nomination, ${n.title}?`}
            wrapperClassName="absolute right-2 top-2"
            className="flex size-7 items-center justify-center rounded-full bg-black/70 text-sm text-muted shadow transition hover:bg-black hover:text-foreground"
          >
            <span aria-hidden>✕</span>
            <span className="sr-only">Withdraw {n.title}</span>
          </ActionButton>
        )}
        {download && (
          <div className="absolute bottom-2 left-2">
            <RadarrButton
              onPoster
              tmdbId={n.tmdbId}
              localId={n.movieId}
              again={again}
              title={n.title}
              profiles={qualities.profiles}
              defaultProfileId={
                radarr && "profileId" in radarr ? radarr.profileId : qualities.defaultId
              }
            />
          </div>
        )}
      </div>
      <p
        className={`mt-2 truncate text-sm font-semibold ${out ? "text-muted" : ""}`}
        title={n.title}
      >
        {n.title}
      </p>
      {n.year && <p className="text-xs tabular-nums text-muted">{n.year}</p>}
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

/** On the server or on its way, marked on the poster. Nothing when Radarr doesn't have it. */
function ServerMark({ status }: { status: RadarrStatus | undefined }) {
  if (status?.state === "downloaded") {
    return (
      <span className="absolute bottom-2 left-2" title="On the server">
        <Badge className="bg-gold text-black">✓ On server</Badge>
      </span>
    );
  }
  if (status?.state === "downloading") {
    return (
      <span className="absolute bottom-2 left-2" title="Downloading in Radarr">
        <Badge className="bg-black/80 text-foreground">
          ⬇ {status.progress !== null ? `${status.progress}%` : "Downloading"}
        </Badge>
      </span>
    );
  }
  return null;
}
