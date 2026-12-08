import Link from "next/link";
import type { MemberStatus } from "@/lib/member-status";
import { CopyButton } from "@/components/copy-button";
import { Avatar } from "@/components/avatar";

type Member = { id: number; name: string; role: "admin" | "member"; avatarUrl: string | null };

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

      <ul className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-3">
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
            : lines.some((l) => l.state !== "done" && l.kind === "nominate")
              ? "/night"
              : lines.some((l) => l.state === "todo" && l.kind === "rate") && lastNight
                ? `/history/${lastNight.cycleId}`
                : null;
          const tile = (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
              <Avatar userId={m.id} name={m.name} url={m.avatarUrl} size="md" />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline gap-x-1.5 text-sm">
                  <span className="min-w-0 truncate">{m.name}</span>
                  {you && <span className="text-xs text-muted">(you)</span>}
                  {m.role === "admin" && <span className="text-xs text-gold">admin</span>}
                </p>
                {lines.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted">
                    {lines.map((l) => (
                      <span key={l.kind} className="flex items-center gap-1.5 whitespace-nowrap">
                        <Mark state={l.state} />
                        {l.text}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
          return (
            <li key={m.id}>
              {href ? (
                <Link
                  href={href}
                  className="block h-full rounded-lg bg-surface-2 px-3 py-3 sm:px-4 ring-1 ring-gold/40 transition hover:ring-gold"
                >
                  {tile}
                </Link>
              ) : (
                <div
                  className={`h-full rounded-lg bg-surface-2 px-3 py-3 sm:px-4 ${you ? "ring-1 ring-gold/40" : ""}`}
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

/** done ✓, todo ○ (still to do), skipped – (missed the night) */
type State = "done" | "todo" | "skipped";
type Line = { kind: "nominate" | "rate"; text: string; state: State };

function Mark({ state }: { state: State }) {
  if (state === "done") return <span className="w-3 text-center text-emerald-300">✓</span>;
  if (state === "skipped") return <span className="w-3 text-center">–</span>;
  return (
    <span className="flex w-3 justify-center">
      <span className="size-2 rounded-full ring-1 ring-muted" />
    </span>
  );
}

function nominationLine(n: number, cap: number): Line {
  return { kind: "nominate", text: `${n}/${cap} nominated`, state: n >= cap ? "done" : "todo" };
}

function ratingLine(rated: boolean, missed: boolean): Line {
  if (rated) return { kind: "rate", text: "Rated", state: "done" };
  if (missed) return { kind: "rate", text: "Missed it", state: "skipped" };
  return { kind: "rate", text: "Not rated", state: "todo" };
}
