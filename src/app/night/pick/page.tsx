import { redirect } from "next/navigation";
import { requireMember } from "@/lib/group";
import { getActiveCycle, getNominees } from "@/lib/cycles";
import { nightTitle } from "@/lib/night-dates";
import { isFamily, selectorOf } from "@/lib/selectors";
import { BackLink } from "@/components/back-link";
import { Nav } from "@/components/nav";
import { GamePicker } from "./game-picker";
import { posterUrl } from "@/lib/tmdb-images";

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
          {nightTitle(cycle.watchDate)} · {nominees.length} nominated
        </p>
        {/* The lineup, to check it's complete before nominations close */}
        {nominees.length > 0 && (
          <ul className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
            {nominees.map((n) => (
              <li key={n.nominationId} className="shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={posterUrl(n.posterPath, "w92") ?? "/poster-missing.svg"}
                  alt={n.title}
                  title={`${n.title} · ${n.nominatedBy}`}
                  className="aspect-[2/3] w-11 rounded object-cover sm:w-12"
                />
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 flex items-start gap-2 text-sm text-muted">
          <span aria-hidden>🔒</span>
          {nominees.length < 2
            ? "You need at least two nominees to play."
            : "Starting a game closes nominations. Starting over reopens them."}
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
