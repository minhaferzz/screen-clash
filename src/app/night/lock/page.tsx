import { redirect } from "next/navigation";
import { requireMember } from "@/lib/group";
import { getActiveCycle, getNominees } from "@/lib/cycles";
import { nightTitle } from "@/lib/night-dates";
import { BackLink } from "@/components/back-link";
import { Nav } from "@/components/nav";
import { LockInForm } from "./lock-in-form";
import { selectorOf } from "@/lib/selectors";

export default async function LockPage({ searchParams }: PageProps<"/night/lock">) {
  const membership = await requireMember();
  const cycle = await getActiveCycle(membership.group.id);
  if (cycle.status === "scheduled") redirect("/night");
  const nominees = await getNominees(cycle.id, membership.group.id);
  const objection = (await searchParams).objection !== undefined;

  return (
    <>
      <Nav membership={membership} />
      <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
        {cycle.status === "choosing" ? (
          <BackLink href={selectorOf(cycle).href}>{selectorOf(cycle).name}</BackLink>
        ) : (
          <BackLink href="/night">This round</BackLink>
        )}
        <h1 className="font-display text-4xl leading-none tracking-wide sm:text-5xl">
          Lock it in{" "}
          <span className="block text-2xl text-muted sm:inline sm:text-5xl">
            <span className="hidden sm:inline">· </span>
            {nightTitle(cycle.watchDate)}
          </span>
        </h1>
        {objection && (
          <p className="mt-4 rounded-lg border border-marquee/50 bg-marquee/10 px-4 py-3 font-display text-xl sm:text-2xl tracking-wide text-marquee">
            🚨 Objection sustained. The floor is open: pick anything.
          </p>
        )}
        <p className="mt-2 text-muted">
          {cycle.status === "choosing"
            ? `${selectorOf(cycle).noun[0].toUpperCase()}${selectorOf(cycle).noun.slice(1)} suggests; you decide. Pick its choice, any nominee, or something completely different.`
            : "Pick any nominee, or something completely different."}
        </p>
        <LockInForm
          pickBadge={selectorOf(cycle).pickBadge}
          noun={selectorOf(cycle).noun}
          cycleId={cycle.id}
          suggestedMovieId={cycle.suggestedMovieId}
          initialDate={cycle.watchDate}
          nominees={nominees.map((n) => ({
            movieId: n.movieId,
            title: n.title,
            year: n.year,
            posterPath: n.posterPath,
            backdropPath: n.backdropPath,
            nominatedBy: n.nominatedBy,
            eliminatedRound: n.eliminatedRound,
          }))}
        />
      </main>
    </>
  );
}
