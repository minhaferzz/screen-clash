import { redirect } from "next/navigation";
import { requireMember } from "@/lib/group";
import { getActiveCycle, getNominees } from "@/lib/cycles";
import { getBracket, getVoteState } from "@/lib/bracket";
import { nextMatchup } from "@/lib/bracket-shared";
import { nightTitle } from "@/lib/night-dates";
import { SELECTORS, selectorOf } from "@/lib/selectors";
import { BackLink } from "@/components/back-link";
import { Nav } from "@/components/nav";
import { HeadToHead } from "./head-to-head";

export default async function HeadToHeadPage() {
  const membership = await requireMember();
  const cycle = await getActiveCycle(membership.group.id);
  // Only while this round is being decided by a bracket.
  if (cycle.status !== "choosing" || selectorOf(cycle).id !== "headToHead") {
    redirect(cycle.status === "choosing" ? selectorOf(cycle).href : "/night");
  }
  const [nominees, matchups] = await Promise.all([
    getNominees(cycle.id, membership.group.id),
    getBracket(cycle.id),
  ]);
  const current = nextMatchup(matchups);
  const votes =
    cycle.liveVotes && current
      ? await getVoteState(current.id, membership.user.id, membership.group.id)
      : null;

  return (
    <>
      <Nav membership={membership} />
      <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <BackLink href="/night">This round</BackLink>
        <h1 className="font-display text-4xl leading-none tracking-wide sm:text-5xl">
          {SELECTORS.headToHead.name}{" "}
          <span className="block text-2xl text-muted sm:inline sm:text-5xl">
            <span className="hidden sm:inline">· </span>
            {nightTitle(cycle.watchDate)}
          </span>
        </h1>
        <HeadToHead
          cycleId={cycle.id}
          matchups={matchups}
          liveVotes={cycle.liveVotes}
          votes={votes}
          movies={nominees.map((n) => ({
            movieId: n.movieId,
            title: n.title,
            year: n.year,
            posterPath: n.posterPath,
            backdropPath: n.backdropPath,
            nominatedBy: n.nominatedBy,
          }))}
        />
      </main>
    </>
  );
}
