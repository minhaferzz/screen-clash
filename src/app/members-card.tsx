import Link from "next/link";
import type { MemberStatus } from "@/lib/member-status";
import { CopyButton } from "@/components/copy-button";

type Member = { id: number; name: string; role: "admin" | "member" };

/**
 * The home page's Members: who's in the group, and who we're waiting on (nominations
 * while the round is open, ratings for the last night). Your own tile links to where
 * you'd act.
 */
export function MembersCard({
  members,
  status,
  youId,
  inviteUrl,
}: {
  members: Member[];
  status: MemberStatus;
  youId: number;
  inviteUrl: string | null;
}) {
  const { nominating, lastNight } = status;
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl tracking-wide text-gold">
            Members ({members.length})
          </h2>
          {(nominating || lastNight) && (
            <p className="text-sm text-muted">
              {[
                nominating && "Nominations for this round",
                lastNight && (
                  <>
                    Ratings for{" "}
                    <Link href={`/history/${lastNight.cycleId}`} className="underline">
                      {lastNight.title}
                    </Link>
                  </>
                ),
              ]
                .filter(Boolean)
                .map((part, i) => (
                  <span key={i}>
                    {i > 0 && " · "}
                    {part}
                  </span>
                ))}
            </p>
          )}
        </div>
        {inviteUrl && <CopyButton text={inviteUrl} label="Copy invite link" />}
      </div>

      <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {members.map((m) => {
          const you = m.id === youId;
          const lines = [
            nominating && nominationLine(nominating.counts[m.id] ?? 0, nominating.cap),
            lastNight?.asked.includes(m.id) &&
              ratingLine(lastNight.rated.includes(m.id), lastNight.missed.includes(m.id)),
          ].filter((l): l is Line => !!l);
          // Your own tile goes where you can act on it.
          const href = !you
            ? null
            : lines.some((l) => l.todo && l.kind === "nominate")
              ? "/night"
              : lines.some((l) => l.todo && l.kind === "rate") && lastNight
                ? `/history/${lastNight.cycleId}`
                : null;
          const tile = (
            <>
              <p className="flex flex-wrap items-baseline gap-x-1.5 text-sm">
                <span className="min-w-0 truncate">{m.name}</span>
                {you && <span className="text-xs text-muted">(you)</span>}
                {m.role === "admin" && <span className="text-xs text-gold">admin</span>}
              </p>
              {lines.map((l) => (
                <p key={l.kind} className={`text-xs ${l.todo ? "text-marquee" : "text-muted"}`}>
                  {l.text}
                </p>
              ))}
            </>
          );
          return (
            <li key={m.id}>
              {href ? (
                <Link
                  href={href}
                  className="block h-full rounded-lg bg-surface-2 px-3 py-2 ring-1 ring-gold/40 transition hover:ring-gold"
                >
                  {tile}
                </Link>
              ) : (
                <div
                  className={`h-full rounded-lg bg-surface-2 px-3 py-2 ${you ? "ring-1 ring-gold/40" : ""}`}
                >
                  {tile}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

type Line = { kind: "nominate" | "rate"; text: string; todo: boolean };

function nominationLine(n: number, cap: number): Line {
  if (n === 0) return { kind: "nominate", text: "Nothing nominated yet", todo: true };
  return {
    kind: "nominate",
    text: n >= cap ? `${n} of ${cap} nominated ✓` : `${n} of ${cap} nominated`,
    todo: false,
  };
}

function ratingLine(rated: boolean, missed: boolean): Line {
  if (rated) return { kind: "rate", text: "Rated ✓", todo: false };
  if (missed) return { kind: "rate", text: "Missed it", todo: false };
  return { kind: "rate", text: "Not rated yet", todo: true };
}
