import Link from "next/link";
import { and, count, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Membership } from "@/lib/group";
import { getActiveCycle } from "@/lib/cycles";
import { nightRef, nightShort } from "@/lib/night-dates";
import { nightsForMovie } from "@/lib/history";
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
  const next = nightRef(cycle.watchDate);

  const [nomination, [{ mine }], library, nights] = await Promise.all([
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
    nightsForMovie(group.id, movieId),
  ]);

  const open = cycle.status === "nominating";
  const isPick = cycle.winnerMovieId === movieId && cycle.status === "scheduled";
  const canNominate = open && !nomination && mine < group.nominationCap;
  const watchedNights = nights.filter((n) => n.status === "watched");

  // One status line, most important first; actions on the right.
  const status: React.ReactNode[] = [];
  if (isPick) {
    status.push(
      <Link key="pick" href="/night" className="font-semibold text-gold hover:underline">
        🎟 Our pick for {next}
      </Link>,
    );
  }
  for (const n of watchedNights) {
    status.push(
      <Link key={n.cycleId} href={`/history/${n.cycleId}`} className="text-gold hover:underline">
        ✓ Watched {nightShort(n.watchDate)} · reviews →
      </Link>,
    );
  }
  if (nomination && !isPick) {
    status.push(
      <span key="nom">
        {nomination.eliminatedRound !== null
          ? `Knocked out in round ${nomination.eliminatedRound}`
          : `Up for ${next}`}
        <span className="text-muted"> · nominated by {nomination.by}</span>
      </span>,
    );
  }
  if (status.length === 0) {
    status.push(
      <span key="none" className="text-muted">
        {open && !canNominate
          ? `You've used all ${group.nominationCap} of your nominations for ${next}`
          : !open && cycle.status !== "watched"
            ? `Nominations for ${next} are closed`
            : "Not on our radar yet"}
      </span>,
    );
  }

  const small = "px-3 py-1.5 text-sm whitespace-nowrap";

  return (
    <section className="card flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5">
      <p className="flex min-w-0 flex-1 basis-64 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        {status.map((node, i) => (
          <span key={i} className="flex items-center gap-2">
            {i > 0 && <span className="text-border">|</span>}
            {node}
          </span>
        ))}
      </p>

      <div className="flex shrink-0 items-center gap-2">
        {library ? (
          <ActionButton
            action={removeFromLibrary.bind(null, movieId)}
            className={`group btn-ghost min-w-28 ${small}`}
            confirm="Remove this movie from the group library?"
          >
            <span
              className="group-hover:hidden"
              title={library.by ? `Added by ${library.by}` : undefined}
            >
              ✓ In library
            </span>
            <span className="hidden group-hover:inline">✕ Remove</span>
          </ActionButton>
        ) : (
          <ActionButton action={addToLibrary.bind(null, movieId)} className={`btn-ghost ${small}`}>
            ＋ Library
          </ActionButton>
        )}
        {canNominate && (
          <ActionButton
            action={nominate.bind(null, cycle.id, tmdbId)}
            className={`btn-primary ${small}`}
          >
            🎡 Nominate{cycle.watchDate ? ` for ${next}` : ""}
          </ActionButton>
        )}
        {open && nomination && (nomination.userId === user.id || role === "admin") && (
          <ActionButton
            action={withdrawNomination.bind(null, nomination.id)}
            className={`btn-ghost ${small}`}
          >
            Withdraw
          </ActionButton>
        )}
      </div>
    </section>
  );
}
