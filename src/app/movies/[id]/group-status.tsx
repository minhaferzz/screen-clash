import Link from "next/link";
import { and, count, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Membership } from "@/lib/group";
import { getActiveCycle } from "@/lib/cycles";
import { nightRef, nightShort } from "@/lib/night-dates";
import { nightsForMovie } from "@/lib/history";
import type { RadarrStatus } from "@/lib/radarr";

/**
 * Where a movie stands with our group: the tags shown under its title, and what you can do
 * about it (nominate, withdraw, add to or remove from the library).
 */
export async function getGroupStatus(membership: Membership, movieId: number) {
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

  // Most important first.
  const tags: Tag[] = [];
  if (isPick) {
    tags.push({ key: "pick", tone: "gold", href: "/night", label: `🎟 Our pick for ${next}` });
  }
  for (const n of nights.filter((n) => n.status === "watched")) {
    tags.push({
      key: `night-${n.cycleId}`,
      tone: "gold",
      href: `/history/${n.cycleId}`,
      label: `✓ Watched ${nightShort(n.watchDate)}`,
      title: "See the group's reviews",
    });
  }
  if (nomination && !isPick) {
    const by = nomination.userId === user.id ? "you" : nomination.by;
    tags.push({
      key: "nom",
      tone: "plain",
      href: "/night",
      label:
        nomination.eliminatedRound !== null
          ? `Knocked out in round ${nomination.eliminatedRound} · by ${by}`
          : `Up for ${next} · by ${by}`,
    });
  }
  if (library) {
    tags.push({
      key: "lib",
      tone: "muted",
      label: "In library",
      title: library.by ? `Added by ${library.by}` : undefined,
    });
  }

  // Why there's no Nominate button, when that's not obvious from the tags.
  let note: string | null = null;
  if (!nomination && !isPick) {
    if (open && !canNominate) {
      note = `You've used all ${group.nominationCap} of your nominations for ${next}.`;
    } else if (!open && cycle.status !== "watched") {
      note = `Nominations for ${next} are closed.`;
    }
  }

  return {
    tags,
    note,
    inLibrary: !!library,
    nominate: canNominate
      ? { cycleId: cycle.id, label: cycle.watchDate ? `Nominate for ${next}` : "Nominate" }
      : null,
    withdrawId:
      open && nomination && (nomination.userId === user.id || role === "admin")
        ? nomination.id
        : null,
  };
}

export type Tag = {
  key: string;
  label: string;
  tone: "gold" | "plain" | "muted";
  href?: string;
  title?: string;
};

const TONES: Record<Tag["tone"], string> = {
  gold: "border-gold/40 bg-gold/10 text-gold",
  plain: "border-border bg-surface/80 text-foreground",
  muted: "border-border bg-surface/60 text-muted",
};

/** Small status pills that wrap like words. Linked ones go where you'd want to look next. */
export function StatusTags({ tags }: { tags: Tag[] }) {
  if (tags.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {tags.map((t) => {
        const cls = `inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs whitespace-nowrap ${TONES[t.tone]}`;
        return (
          <li key={t.key}>
            {t.href ? (
              <Link
                href={t.href}
                title={t.title}
                className={`${cls} transition hover:brightness-125`}
              >
                {t.label}
                <span aria-hidden className="opacity-60">
                  →
                </span>
              </Link>
            ) : (
              <span title={t.title} className={cls}>
                {t.label}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** What Radarr has, as a tag. Nothing when Radarr is off or doesn't have the movie. */
export function radarrTag(status: RadarrStatus): Tag | null {
  switch (status.state) {
    case "downloaded":
      return { key: "radarr", tone: "gold", label: "✓ On the server" };
    case "downloading":
      return {
        key: "radarr",
        tone: "plain",
        label: status.progress !== null ? `Downloading ${status.progress}%` : "Downloading",
      };
    case "wanted":
      return {
        key: "radarr",
        tone: "muted",
        label: "Wanted in Radarr",
        title: "Waiting for a release",
      };
    case "unmonitored":
      return { key: "radarr", tone: "muted", label: "In Radarr, not monitored" };
    case "error":
      return { key: "radarr", tone: "muted", label: "Radarr unreachable", title: status.message };
    default:
      return null;
  }
}
