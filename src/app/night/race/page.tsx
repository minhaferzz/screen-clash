import { redirect } from "next/navigation";
import { requireMember } from "@/lib/group";
import { getActiveCycle, getNominees, getSpinLog } from "@/lib/cycles";
import { nightTitle } from "@/lib/night-dates";
import { SELECTORS, selectorOf } from "@/lib/selectors";
import { BackLink } from "@/components/back-link";
import { Nav } from "@/components/nav";
import { isRaceMode } from "@/lib/race-shared";
import { TheRace } from "./the-race";

export default async function RacePage() {
  const membership = await requireMember();
  const cycle = await getActiveCycle(membership.group.id);
  if (cycle.status !== "choosing" || selectorOf(cycle).id !== "race") {
    redirect(cycle.status === "choosing" ? selectorOf(cycle).href : "/night");
  }
  const [nominees, log] = await Promise.all([
    getNominees(cycle.id, membership.group.id),
    getSpinLog(cycle.id),
  ]);

  return (
    <>
      <Nav membership={membership} />
      <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <BackLink href="/night">This round</BackLink>
        <h1 className="font-display text-4xl leading-none tracking-wide sm:text-5xl">
          {SELECTORS.race.name}{" "}
          <span className="block text-2xl text-muted sm:inline sm:text-5xl">
            <span className="hidden sm:inline">· </span>
            {nightTitle(cycle.watchDate)}
          </span>
        </h1>
        <TheRace
          cycleId={cycle.id}
          mode={isRaceMode(cycle.selectorMode) ? cycle.selectorMode : "heats"}
          nominees={nominees.map((n) => ({
            movieId: n.movieId,
            title: n.title,
            year: n.year,
            posterPath: n.posterPath,
            backdropPath: n.backdropPath,
            nominatedBy: n.nominatedBy,
            eliminatedRound: n.eliminatedRound,
          }))}
          log={log.map((l) => ({ id: l.id, round: l.round, title: l.title }))}
        />
      </main>
    </>
  );
}
