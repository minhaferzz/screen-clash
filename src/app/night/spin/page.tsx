import { requireMember } from "@/lib/group";
import { getActiveCycle, getNominees, getSpinLog } from "@/lib/cycles";
import { nightTitle } from "@/lib/night-dates";
import { BackLink } from "@/components/back-link";
import { Nav } from "@/components/nav";
import { redirect } from "next/navigation";
import { selectorOf } from "@/lib/selectors";
import { WheelIcon } from "@/components/wheel-icon";
import { StartChoosingButton } from "../start-choosing-button";
import { Spinner } from "./spinner";

export default async function SpinPage() {
  const membership = await requireMember();
  const cycle = await getActiveCycle(membership.group.id);
  // This round is using a different selector.
  if (cycle.status === "choosing" && selectorOf(cycle).id !== "wheel") {
    redirect(selectorOf(cycle).href);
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
          The Showdown{" "}
          <span className="block text-2xl text-muted sm:inline sm:text-5xl">
            <span className="hidden sm:inline">· </span>
            {nightTitle(cycle.watchDate)}
          </span>
        </h1>
        {cycle.status === "nominating" ? (
          <div className="card mx-auto mt-10 max-w-md space-y-4 p-6 text-center">
            <p className="font-display text-2xl tracking-wide text-gold">Nominations are open</p>
            <p className="text-sm text-muted">
              {nominees.length < 2
                ? "The wheel needs at least two nominees."
                : `${nominees.length} movies nominated. Close nominations to put them on the wheel.`}
            </p>
            <StartChoosingButton
              cycleId={cycle.id}
              selector="wheel"
              disabled={nominees.length < 2}
              className="btn-primary inline-flex w-full items-center justify-center gap-2"
            >
              <WheelIcon /> Close nominations &amp; spin
            </StartChoosingButton>
          </div>
        ) : (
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
        )}
      </main>
    </>
  );
}
