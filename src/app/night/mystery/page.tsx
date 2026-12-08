import { redirect } from "next/navigation";
import { requireMember } from "@/lib/group";
import { getActiveCycle, getNominees } from "@/lib/cycles";
import { getDoors } from "@/lib/doors";
import { isMysteryMode } from "@/lib/doors-shared";
import { nightTitle } from "@/lib/night-dates";
import { SELECTORS, selectorOf } from "@/lib/selectors";
import { BackLink } from "@/components/back-link";
import { Nav } from "@/components/nav";
import { MysteryPick } from "./mystery-pick";

export default async function MysteryPage() {
  const membership = await requireMember();
  const cycle = await getActiveCycle(membership.group.id);
  if (cycle.status !== "choosing" || selectorOf(cycle).id !== "mystery") {
    redirect(cycle.status === "choosing" ? selectorOf(cycle).href : "/night");
  }
  const over = cycle.suggestedMovieId !== null;
  const [nominees, doors] = await Promise.all([
    getNominees(cycle.id, membership.group.id),
    getDoors(cycle.id, over),
  ]);

  return (
    <>
      <Nav membership={membership} />
      <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <BackLink href="/night">This round</BackLink>
        <h1 className="font-display text-4xl leading-none tracking-wide sm:text-5xl">
          {SELECTORS.mystery.name}{" "}
          <span className="block text-2xl text-muted sm:inline sm:text-5xl">
            <span className="hidden sm:inline">· </span>
            {nightTitle(cycle.watchDate)}
          </span>
        </h1>
        <MysteryPick
          cycleId={cycle.id}
          doors={doors}
          mode={isMysteryMode(cycle.selectorMode) ? cycle.selectorMode : "pick"}
          pick={cycle.suggestedMovieId}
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
