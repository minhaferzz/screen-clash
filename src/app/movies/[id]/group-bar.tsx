import Link from "next/link";
import { and, count, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Membership } from "@/lib/group";
import { getActiveCycle, monthLabel, watchedMonths } from "@/lib/cycles";
import { ActionButton } from "@/components/action-button";
import { nominate, withdrawNomination } from "@/app/night/actions";
import { addToLibrary, removeFromLibrary } from "../actions";

/** Where this movie stands with our group, and what we can do with it. */
export async function GroupBar({
  membership,
  movieId,
  tmdbId,
}: {
  membership: Membership;
  movieId: number;
  tmdbId: number;
}) {
  const { user, group, role } = membership;
  const cycle = await getActiveCycle(group.id);
  const month = monthLabel(cycle.month);

  const [nomination, [{ mine }], library, watched] = await Promise.all([
    db
      .select({
        id: schema.nominations.id,
        userId: schema.nominations.userId,
        by: schema.users.name,
        eliminatedRound: schema.nominations.eliminatedRound,
      })
      .from(schema.nominations)
      .innerJoin(schema.users, eq(schema.users.id, schema.nominations.userId))
      .where(and(eq(schema.nominations.cycleId, cycle.id), eq(schema.nominations.movieId, movieId)))
      .then((r) => r[0]),
    db
      .select({ mine: count() })
      .from(schema.nominations)
      .where(and(eq(schema.nominations.cycleId, cycle.id), eq(schema.nominations.userId, user.id))),
    db
      .select({ by: schema.users.name })
      .from(schema.libraryItems)
      .leftJoin(schema.users, eq(schema.users.id, schema.libraryItems.addedBy))
      .where(
        and(eq(schema.libraryItems.groupId, group.id), eq(schema.libraryItems.movieId, movieId)),
      )
      .then((r) => r[0]),
    watchedMonths(group.id, [movieId]),
  ]);

  const open = cycle.status === "nominating";
  const isPick = cycle.winnerMovieId === movieId && cycle.status === "scheduled";
  const canNominate = open && !nomination && mine < group.nominationCap;
  const watchedIn = watched.get(movieId);

  const chips: string[] = [];
  if (watchedIn) chips.push(`✓ Watched ${watchedIn}`);
  if (isPick) chips.push(`🎟 We're watching it for ${month}`);
  if (nomination) {
    chips.push(
      nomination.eliminatedRound !== null
        ? `Nominated by ${nomination.by} · out in round ${nomination.eliminatedRound}`
        : `In the ${month} round · nominated by ${nomination.by}`,
    );
  }
  if (library) chips.push(`In our library${library.by ? ` · added by ${library.by}` : ""}`);

  return (
    <section className="card flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
      <span className="font-display text-xl tracking-wide text-gold">{group.name}</span>

      <div className="flex flex-wrap gap-2">
        {chips.length === 0 && <span className="text-sm text-muted">Not on our radar yet.</span>}
        {chips.map((c) => (
          <span key={c} className="rounded-full bg-surface-2 px-3 py-1 text-xs">
            {c}
          </span>
        ))}
      </div>

      <div className="ml-auto flex flex-wrap items-start gap-2">
        {canNominate && (
          <ActionButton
            action={nominate.bind(null, cycle.id, tmdbId)}
            className="btn-primary px-3 py-1.5 text-sm"
          >
            🎡 Nominate for {month}
          </ActionButton>
        )}
        {open && !nomination && !canNominate && (
          <span className="self-center text-xs text-muted">
            You&apos;ve used all {group.nominationCap} nominations
          </span>
        )}
        {open && nomination && (nomination.userId === user.id || role === "admin") && (
          <ActionButton
            action={withdrawNomination.bind(null, nomination.id)}
            className="btn-ghost px-3 py-1.5 text-sm"
          >
            Withdraw nomination
          </ActionButton>
        )}
        {!open && !nomination && !isPick && cycle.status !== "watched" && (
          <Link href="/night" className="self-center text-xs text-muted underline">
            Nominations for {month} are closed
          </Link>
        )}

        {library ? (
          <ActionButton
            action={removeFromLibrary.bind(null, movieId)}
            className="btn-ghost px-3 py-1.5 text-sm"
          >
            Remove from library
          </ActionButton>
        ) : (
          <ActionButton
            action={addToLibrary.bind(null, movieId)}
            className="btn-ghost px-3 py-1.5 text-sm"
          >
            ＋ Add to library
          </ActionButton>
        )}
      </div>
    </section>
  );
}
