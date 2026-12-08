import Link from "next/link";
import { requireMember } from "@/lib/group";
import { getActiveCycle, getNominees, getSpinLog } from "@/lib/cycles";
import { nightTitle } from "@/lib/night-dates";
import { Nav } from "@/components/nav";
import { Spinner } from "./spinner";

export default async function SpinPage() {
  const membership = await requireMember();
  const cycle = await getActiveCycle(membership.group.id);
  const [nominees, log] = await Promise.all([
    getNominees(cycle.id, membership.group.id),
    getSpinLog(cycle.id),
  ]);

  return (
    <>
      <Nav membership={membership} />
      <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        {/* Phones: back link on top, date under the title. sm and up: one row. */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
          <Link
            href="/night"
            className="text-sm text-muted hover:text-foreground sm:order-last sm:shrink-0"
          >
            ← Back to the round
          </Link>
          <h1 className="font-display text-4xl leading-none tracking-wide sm:text-5xl">
            The Showdown{" "}
            <span className="block text-2xl text-muted sm:inline sm:text-5xl">
              <span className="hidden sm:inline">· </span>
              {nightTitle(cycle.watchDate)}
            </span>
          </h1>
        </div>
        <Spinner
          cycleId={cycle.id}
          locked={cycle.status === "scheduled"}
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
