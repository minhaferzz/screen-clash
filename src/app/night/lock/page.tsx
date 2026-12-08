import Link from "next/link";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/group";
import { getActiveCycle, getNominees } from "@/lib/cycles";
import { nightTitle } from "@/lib/night-dates";
import { Nav } from "@/components/nav";
import { LockInForm } from "./lock-in-form";

export default async function LockPage() {
  const membership = await requireMember();
  const cycle = await getActiveCycle(membership.group.id);
  if (cycle.status === "scheduled") redirect("/night");
  const nominees = await getNominees(cycle.id, membership.group.id);

  return (
    <>
      <Nav membership={membership} />
      <main className="mx-auto w-full max-w-3xl px-6 py-10">
        <div className="flex items-baseline justify-between">
          <h1 className="font-display text-5xl tracking-wide">
            Lock it in <span className="text-muted">· {nightTitle(cycle.watchDate)}</span>
          </h1>
          <Link href="/night/spin" className="text-sm text-muted hover:text-foreground">
            ← Back to the spinner
          </Link>
        </div>
        <p className="mt-2 text-muted">
          The wheel suggests; you decide. Pick the spinner&apos;s choice, any nominee, or something
          completely different.
        </p>
        <LockInForm
          cycleId={cycle.id}
          suggestedMovieId={cycle.suggestedMovieId}
          initialDate={cycle.watchDate}
          nominees={nominees.map((n) => ({
            movieId: n.movieId,
            title: n.title,
            year: n.year,
            posterPath: n.posterPath,
            eliminatedRound: n.eliminatedRound,
          }))}
        />
      </main>
    </>
  );
}
