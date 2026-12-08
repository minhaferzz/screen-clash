import Link from "next/link";
import { requireMember } from "@/lib/group";
import { getActiveCycle, getNominees, getSpinLog, monthLabel } from "@/lib/cycles";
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
      <main className="mx-auto w-full max-w-5xl px-6 py-8">
        <div className="flex items-baseline justify-between">
          <h1 className="font-display text-5xl tracking-wide">
            The Showdown <span className="text-muted">· {monthLabel(cycle.month)}</span>
          </h1>
          <Link href="/night" className="text-sm text-muted hover:text-foreground">
            ← Back to the round
          </Link>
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
