import Link from "next/link";
import { requireMember } from "@/lib/group";
import { listEvents } from "@/lib/awards";
import { periodLabel } from "@/lib/awards-shared";
import { Nav } from "@/components/nav";

const STATUS: Record<string, string> = {
  nominating: "Nominations open",
  voting: "Voting open",
  revealed: "Winners revealed",
};

export default async function AwardsPage() {
  const membership = await requireMember();
  const events = await listEvents(membership.group.id);
  const open = events.find((e) => e.status !== "revealed");
  const isAdmin = membership.role === "admin";

  return (
    <>
      <Nav membership={membership} />
      <main className="mx-auto w-full max-w-5xl space-y-8 px-4 py-6 sm:px-6 sm:py-10">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl leading-none tracking-wide sm:text-5xl">Awards</h1>
            <p className="text-muted">
              Nominate, vote, and open the envelopes together. For a year, a quarter, or any stretch of movie nights.
            </p>
          </div>
          {isAdmin && !open && (
            <Link href="/awards/new" className="rounded-md bg-gold px-4 py-2 font-semibold text-black hover:bg-gold-dark">
              Start new awards
            </Link>
          )}
        </header>

        {events.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-8 text-center text-muted">
            <p className="font-display text-2xl tracking-wide text-foreground">No awards yet</p>
            <p className="mt-1">
              {isAdmin
                ? "Start one whenever you like: pick the movie nights it honors, then everyone nominates."
                : "An admin can start one whenever the group's ready."}
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {events.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/awards/${e.id}`}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 transition hover:bg-surface-2 ${
                    e.status === "revealed" ? "border-border bg-surface" : "border-gold/50 bg-gold/5"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-display text-2xl tracking-wide">{e.name}</p>
                    <p className="text-sm text-muted">Movie nights from {periodLabel(e.periodStart, e.periodEnd)}</p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-sm ${
                      e.status === "revealed" ? "bg-surface-2 text-muted" : "bg-gold text-black"
                    }`}
                  >
                    {STATUS[e.status]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {isAdmin && open && (
          <p className="text-sm text-muted">One awards at a time: finish {open.name} to start another.</p>
        )}
      </main>
    </>
  );
}
