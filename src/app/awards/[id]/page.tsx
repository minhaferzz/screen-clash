import { notFound } from "next/navigation";
import { requireMember } from "@/lib/group";
import {
  getEvent,
  getNominees,
  getResults,
  loadPeriodData,
  myBallots,
  myNominations,
  turnout,
} from "@/lib/awards";
import { awardsOpened, buildPool, periodLabel, type PoolEntry, type PoolId } from "@/lib/awards-shared";
import { Nav } from "@/components/nav";
import { BackLink } from "@/components/back-link";
import { Avatar } from "@/components/avatar";
import { LiveAwards } from "../shared";
import { AdminBar } from "./admin-bar";
import { NominateBoard } from "./nominate-board";
import { BallotBoard } from "./ballot-board";
import { RevealShow, type ShowAward } from "./reveal-show";

const STEPS = [
  { status: "nominating", label: "Nominations" },
  { status: "voting", label: "Voting" },
  { status: "revealed", label: "The reveal" },
] as const;

export default async function AwardsEventPage({ params }: PageProps<"/awards/[id]">) {
  const membership = await requireMember();
  const { id } = await params;
  const found = /^\d+$/.test(id) ? await getEvent(membership.group.id, Number(id)) : null;
  if (!found) notFound();
  const { event, categories } = found;
  const isAdmin = membership.role === "admin";
  const me = membership.user.id;
  const stepIndex = STEPS.findIndex((s) => s.status === event.status);

  let body: React.ReactNode;
  let people: Awaited<ReturnType<typeof turnout>> | null = null;

  if (event.status === "nominating") {
    const [data, mine, existing, t] = await Promise.all([
      loadPeriodData(membership.group.id, { start: event.periodStart, end: event.periodEnd }),
      myNominations(event.id, me),
      getNominees(categories.map((c) => c.id)),
      turnout(event.id, membership.group.id),
    ]);
    people = t;
    body = (
      <NominateBoard
        categories={categories.map((c) => {
          // Write-ins anyone has made join the pool, so others can back them too (no counts shown).
          const writeIns: PoolEntry[] = existing
            .filter((n) => n.categoryId === c.id && n.kind === "writein")
            .map((n) => ({ key: n.key, label: n.label, sub: n.sub, img: null, kind: "writein" }));
          return {
            id: c.id,
            name: c.name,
            type: c.type,
            entries: [...writeIns, ...buildPool(c.pool as PoolId, data)],
          };
        })}
        mine={mine}
      />
    );
  } else if (event.status === "voting") {
    const [nominees, mine, t] = await Promise.all([
      getNominees(
        categories.map((c) => c.id),
        true,
      ),
      myBallots(event.id, me),
      turnout(event.id, membership.group.id),
    ]);
    people = t;
    body = (
      <BallotBoard
        categories={categories
          .map((c) => ({
            id: c.id,
            name: c.name,
            // Nomination counts stay secret: only the nominees themselves go out.
            nominees: nominees
              .filter((n) => n.categoryId === c.id)
              .map(({ id, label, sub, img, kind, userId }) => ({ id, label, sub, img, kind, userId })),
          }))
          .filter((c) => c.nominees.length > 0)}
        skipped={categories.filter((c) => !nominees.some((n) => n.categoryId === c.id)).map((c) => c.name)}
        mine={mine}
      />
    );
  } else {
    const results = await getResults(categories);
    const opened = awardsOpened(event.revealStep, results.length);
    const awards: ShowAward[] = results.map((r, i) => ({
      id: r.category.id,
      name: r.category.name,
      nominees: r.nominees.map(({ id, label, sub, img, kind, userId }) => ({ id, label, sub, img, kind, userId })),
      // Winners and counts leave the server only once their envelope is open.
      ...(i < opened && {
        winnerId: r.winner?.id ?? null,
        ballotCount: r.ballotCount,
        rounds: r.rounds,
      }),
    }));
    body = <RevealShow eventId={event.id} eventName={event.name} step={event.revealStep} awards={awards} isHost={isAdmin} />;
  }

  return (
    <>
      <Nav membership={membership} />
      <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:space-y-8 sm:px-6 sm:py-10">
        <header className="space-y-3">
          <BackLink href="/awards">Awards</BackLink>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="font-display text-4xl leading-none tracking-wide sm:text-6xl">{event.name}</h1>
              <p className="mt-1 text-muted">Honoring movie nights from {periodLabel(event.periodStart, event.periodEnd)}</p>
            </div>
            <LiveAwards eventId={event.id} />
          </div>
          <ol className="grid grid-cols-3 gap-1 text-xs sm:text-sm">
            {STEPS.map((s, i) => (
              <li
                key={s.status}
                className={`rounded-md px-3 py-2 ${
                  i === stepIndex ? "bg-gold text-black" : i < stepIndex ? "bg-surface-2" : "bg-surface text-muted"
                }`}
              >
                <span className="opacity-60">{i + 1}.</span> {s.label}
              </li>
            ))}
          </ol>
        </header>

        {people && (
          <Turnout
            members={people.members}
            done={event.status === "nominating" ? people.nominated : people.voted}
            label={event.status === "nominating" ? "have nominated" : "have voted in every category"}
          />
        )}

        {body}

        {isAdmin && (
          <AdminBar
            eventId={event.id}
            name={event.name}
            status={event.status}
            revealStep={event.revealStep}
            votedCount={people?.voted.length ?? 0}
            memberCount={people?.members.length ?? 0}
          />
        )}
      </main>
    </>
  );
}

function Turnout({
  members,
  done,
  label,
}: {
  members: { id: number; name: string; avatarUrl: string | null }[];
  done: number[];
  label: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
      <div className="flex -space-x-1.5">
        {members.map((m) => (
          <span key={m.id} title={`${m.name}${done.includes(m.id) ? " ✓" : ""}`} className={done.includes(m.id) ? "" : "opacity-30"}>
            <Avatar userId={m.id} name={m.name} url={m.avatarUrl} size="sm" className="ring-2 ring-background" />
          </span>
        ))}
      </div>
      <span>
        <span className="text-foreground">{done.length}</span> of {members.length} {label}
      </span>
    </div>
  );
}
