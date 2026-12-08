import { redirect } from "next/navigation";
import { requireMember } from "@/lib/group";
import { getActiveCycle, getNominees } from "@/lib/cycles";
import { nightTitle } from "@/lib/night-dates";
import { isFamily, selectorOf } from "@/lib/selectors";
import { BackLink } from "@/components/back-link";
import { Nav } from "@/components/nav";
import { GamePicker } from "./game-picker";

/** Closing nominations: choose how this round picks its movie. */
export default async function PickPage() {
  const membership = await requireMember();
  const cycle = await getActiveCycle(membership.group.id);
  if (cycle.status === "choosing") redirect(selectorOf(cycle).href);
  if (cycle.status !== "nominating") redirect("/night");
  const nominees = await getNominees(cycle.id, membership.group.id);

  return (
    <>
      <Nav membership={membership} />
      <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
        <BackLink href="/night">This round</BackLink>
        <h1 className="font-display text-4xl leading-none tracking-wide sm:text-5xl">
          How are we picking tonight?
        </h1>
        <p className="mt-2 text-muted">
          {nightTitle(cycle.watchDate)} · {nominees.length} nominated.{" "}
          {nominees.length < 2
            ? "You need at least two nominees to play."
            : "Starting a game closes nominations; starting over reopens them."}
        </p>
        <GamePicker
          cycleId={cycle.id}
          nominees={nominees.length}
          defaultFamily={
            isFamily(membership.group.defaultFamily) ? membership.group.defaultFamily : null
          }
          surpriseExcluded={membership.group.surpriseExcluded}
        />
      </main>
    </>
  );
}
