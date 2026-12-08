import Link from "next/link";
import { requireMember } from "@/lib/group";
import { getStats, type MemberStat, type Night } from "@/lib/stats";
import { posterUrl } from "@/lib/tmdb-images";
import { nightShort, nightTick } from "@/lib/night-dates";
import { Nav } from "@/components/nav";
import { BarList } from "./bar-list";
import { RatingTimeline } from "./rating-timeline";
import { LuckVsChoice } from "./luck-vs-choice";

export default async function StatsPage({ searchParams }: PageProps<"/stats">) {
  const membership = await requireMember();
  const { year: raw } = await searchParams;
  const year = typeof raw === "string" && /^\d{4}$/.test(raw) ? raw : undefined;
  const s = await getStats(membership.group.id, membership.user.id, year);

  const rated = s.nights.filter((n) => n.avg !== null);
  const byAvg = [...rated].sort((a, b) => b.avg! - a.avg!);
  const divisive = rated
    .filter((n) => n.spread !== null && n.ratings.length >= 2)
    .sort((a, b) => b.spread! - a.spread!)[0];
  const raters = s.members.filter((m) => m.avgGiven !== null);
  const harshest = minBy(raters, (m) => m.avgGiven!);
  const generous = minBy(raters, (m) => -m.avgGiven!);
  const hottest = minBy(
    s.members.filter((m) => m.hotTake !== null),
    (m) => -m.hotTake!,
  );
  const tasteWins = minBy(
    s.members.filter((m) => m.pickAvg !== null),
    (m) => -m.pickAvg!,
  );

  return (
    <>
      <Nav membership={membership} />
      <main className="mx-auto w-full max-w-5xl space-y-8 px-4 py-6 sm:space-y-12 sm:px-6 sm:py-10">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl leading-none tracking-wide sm:text-5xl">Stats</h1>
            <p className="text-muted">
              {membership.group.name}, {year ?? "all time"}.
            </p>
          </div>
          <nav className="flex flex-wrap gap-1 text-sm" aria-label="Year">
            {[undefined, ...s.years].map((y) => (
              <Link
                key={y ?? "all"}
                href={y ? `/stats?year=${y}` : "/stats"}
                className={`rounded-full px-3 py-1 ${
                  y === year
                    ? "bg-gold text-black"
                    : "bg-surface-2 text-muted hover:text-foreground"
                }`}
              >
                {y ?? "All time"}
              </Link>
            ))}
          </nav>
        </header>

        {s.lockedCount > 0 && (
          <p className="card px-4 py-3 text-sm text-muted">
            🔒 {s.lockedCount} movie night{s.lockedCount === 1 ? " is" : "s are"} left out of the
            numbers below until you{" "}
            <Link href="/history" className="underline">
              rate {s.lockedCount === 1 ? "it" : "them"}
            </Link>
            .
          </p>
        )}

        <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Tile label="Movie nights" value={String(s.nights.length)} />
          <Tile label="Hours watched" value={s.hours.toFixed(s.hours < 10 ? 1 : 0)} />
          <Tile label="Group average" value={s.avgRating?.toFixed(1) ?? "–"} suffix="/10" />
          <Tile
            label="Nominations"
            value={String(s.members.reduce((a, m) => a + m.nominations, 0))}
          />
        </section>

        {s.nights.length === 0 ? (
          <p className="text-muted">
            No movie nights {year ? `in ${year}` : "yet"}. Stats fill in as you watch and rate.
          </p>
        ) : (
          <>
            <Section title="Scores over time" sub="Group average for each movie night">
              {rated.length === 0 ? (
                <p className="text-sm text-muted">No ratings you can see yet.</p>
              ) : (
                <>
                  <RatingTimeline
                    points={rated.map((n) => ({
                      label: nightTick(n.date),
                      title: n.movie.title,
                      value: n.avg!,
                      count: n.ratings.length,
                    }))}
                  />
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer text-muted">Show as a table</summary>
                    <table className="mt-2 w-full text-left">
                      <thead className="text-muted">
                        <tr>
                          <th className="py-1 font-normal">Date</th>
                          <th className="font-normal">Movie</th>
                          <th className="text-right font-normal">Average</th>
                          <th className="text-right font-normal">Ratings</th>
                        </tr>
                      </thead>
                      <tbody className="tabular-nums">
                        {rated.map((n) => (
                          <tr key={n.cycleId} className="border-t border-border">
                            <td className="py-1">{nightShort(n.date)}</td>
                            <td>
                              <Link href={`/history/${n.cycleId}`} className="hover:underline">
                                {n.movie.title}
                              </Link>
                            </td>
                            <td className="text-right">{n.avg!.toFixed(1)}</td>
                            <td className="text-right">{n.ratings.length}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </details>
                </>
              )}
            </Section>

            {rated.length > 0 && (
              <section className="grid gap-4 md:grid-cols-3">
                <Spotlight
                  label="Best of the bunch"
                  night={byAvg[0]}
                  stat={byAvg[0].avg!.toFixed(1)}
                />
                {rated.length > 1 && (
                  <Spotlight
                    label="Rock bottom"
                    night={byAvg[byAvg.length - 1]}
                    stat={byAvg[byAvg.length - 1].avg!.toFixed(1)}
                  />
                )}
                {divisive && (
                  <Spotlight
                    label="Most divisive"
                    night={divisive}
                    stat={`±${divisive.spread!.toFixed(1)}`}
                    detail={`Scores from ${Math.min(...divisive.ratings.map((r) => r.rating))} to ${Math.max(...divisive.ratings.map((r) => r.rating))}`}
                  />
                )}
              </section>
            )}

            <div className="grid gap-10 md:grid-cols-2">
              <Section title="Genres">
                <BarList bars={s.genres} unit={["movie", "movies"]} />
              </Section>
              <Section title="Decades">
                <BarList bars={s.decades} unit={["movie", "movies"]} />
              </Section>
              <Section title="Familiar faces" sub="Actors we've seen more than once">
                <BarList
                  bars={s.actors.map((a) => ({ label: a.name, value: a.value }))}
                  unit={["movie", "movies"]}
                />
              </Section>
              <Section title="Repeat directors">
                <BarList
                  bars={s.directors.map((a) => ({ label: a.name, value: a.value }))}
                  unit={["movie", "movies"]}
                />
              </Section>
            </div>
          </>
        )}

        <Section title="The members">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Award
              label="Whose taste wins"
              m={tasteWins}
              stat={(m) => `${m.pickAvg!.toFixed(1)} avg for their picks`}
            />
            <Award
              label="Harshest critic"
              m={harshest}
              stat={(m) => `gives ${m.avgGiven!.toFixed(1)} on average`}
            />
            <Award
              label="Most generous"
              m={generous}
              stat={(m) => `gives ${m.avgGiven!.toFixed(1)} on average`}
            />
            <Award
              label="Hottest takes"
              m={hottest}
              stat={(m) => `${m.hotTake!.toFixed(1)} points off the group`}
            />
          </div>
          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-muted">
                <tr>
                  <th className="py-2 font-normal">Member</th>
                  <Th>Nominated</Th>
                  <Th>Won</Th>
                  <Th>Win rate</Th>
                  <Th title="Average group score for the movies they picked">Pick score</Th>
                  <Th>Rated</Th>
                  <Th>Avg given</Th>
                  <Th title="Average distance from everyone else's score">Hot take</Th>
                  <Th>Showed up</Th>
                  <Th title="Lost in the final round">Bridesmaid</Th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {s.members.map((m) => (
                  <tr key={m.id} className="border-t border-border">
                    <td className="py-2 font-semibold">{m.name}</td>
                    <Td>{m.nominations}</Td>
                    <Td>{m.wins}</Td>
                    <Td>
                      {m.nominations ? `${Math.round((m.wins / m.nominations) * 100)}%` : "–"}
                    </Td>
                    <Td>{m.pickAvg?.toFixed(1) ?? "–"}</Td>
                    <Td>{m.rated}</Td>
                    <Td>{m.avgGiven?.toFixed(1) ?? "–"}</Td>
                    <Td>{m.hotTake?.toFixed(1) ?? "–"}</Td>
                    <Td>{m.attendanceKnown ? `${m.attended}/${s.nights.length}` : "–"}</Td>
                    <Td>{m.bridesmaid || "–"}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section
          title="Taste twins"
          sub="Average gap between two people's scores on the nights they both rated. Brighter means closer."
        >
          <Compatibility members={s.members} pairs={s.pairs} />
        </Section>

        <Section
          title="Luck vs. choice"
          sub="The group's average score, by how the movie was picked."
        >
          <LuckVsChoice luck={s.luck} />
        </Section>

        <Section title="The wheel">
          <div className="grid gap-4 sm:grid-cols-3">
            <Tile label="Spins that stuck" value={String(s.spinner.spins)} />
            <Tile label="Undone or re-spun" value={String(s.spinner.undone)} />
            <Tile label="Times we overruled it" value={String(s.spinner.overrides)} />
          </div>
          <div className="mt-8 grid gap-10 md:grid-cols-2">
            <div>
              <h3 className="mb-2 text-sm text-muted">Animation variants</h3>
              <BarList bars={s.spinner.variants} unit={["spin", "spins"]} />
            </div>
            <div>
              <h3 className="mb-2 text-sm text-muted">Always nominated, never picked</h3>
              <BarList
                bars={s.spinner.neverPicked.map((n) => ({
                  label: n.title,
                  value: n.value,
                  href: `/movies/${n.id}`,
                }))}
                unit={["nomination", "nominations"]}
              />
            </div>
          </div>
        </Section>
      </main>
    </>
  );
}

function minBy<T>(xs: T[], f: (x: T) => number): T | undefined {
  return xs.reduce<T | undefined>(
    (best, x) => (best === undefined || f(x) < f(best) ? x : best),
    undefined,
  );
}

function Section({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="font-display text-2xl tracking-wide text-gold sm:text-3xl">{title}</h2>
      {sub && <p className="text-sm text-muted">{sub}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Tile({ label, value, suffix }: { label: string; value: string; suffix?: string }) {
  return (
    <div className="card p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-3xl font-semibold">
        {value}
        {suffix && <span className="text-base font-normal text-muted">{suffix}</span>}
      </p>
    </div>
  );
}

function Spotlight({
  label,
  night,
  stat,
  detail,
}: {
  label: string;
  night: Night;
  stat: string;
  detail?: string;
}) {
  return (
    <Link
      href={`/history/${night.cycleId}`}
      className="card flex gap-4 p-3 transition hover:bg-surface-2"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={posterUrl(night.movie.posterPath, "w185") ?? "/poster-missing.svg"}
        alt=""
        className="aspect-[2/3] w-16 rounded-md object-cover"
      />
      <div className="min-w-0">
        <p className="text-xs uppercase tracking-widest text-muted">{label}</p>
        <p className="truncate font-semibold">{night.movie.title}</p>
        <p className="text-2xl font-semibold tabular-nums">{stat}</p>
        {detail && <p className="text-xs text-muted">{detail}</p>}
      </div>
    </Link>
  );
}

function Award({
  label,
  m,
  stat,
}: {
  label: string;
  m: MemberStat | undefined;
  stat: (m: MemberStat) => string;
}) {
  return (
    <div className="card p-4">
      <p className="text-xs uppercase tracking-widest text-muted">{label}</p>
      <p className="mt-1 text-lg font-semibold">{m?.name ?? "–"}</p>
      {m && <p className="text-xs text-muted">{stat(m)}</p>}
    </div>
  );
}

function Th({ children, title }: { children: React.ReactNode; title?: string }) {
  return (
    <th className="text-right font-normal" title={title}>
      {children}
    </th>
  );
}

function Td({ children }: { children: React.ReactNode }) {
  return <td className="text-right">{children}</td>;
}

/** Sequential gold: a closer pair gets a brighter cell. Five steps, then a table-like label. */
const STEPS = [0.12, 0.3, 0.5, 0.72, 1];

function Compatibility({
  members,
  pairs,
}: {
  members: MemberStat[];
  pairs: { a: number; b: number; diff: number; n: number }[];
}) {
  const people = members.filter((m) => pairs.some((p) => p.a === m.id || p.b === m.id));
  if (people.length < 2) {
    return <p className="text-sm text-muted">Needs two people rating the same movie.</p>;
  }
  const pairOf = (a: number, b: number) =>
    pairs.find((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a));
  // A 0-point gap is identical taste; 4+ points apart is about as far as it gets.
  const step = (diff: number) => Math.min(4, Math.floor((1 - Math.min(diff, 4) / 4) * 5));

  return (
    <div className="overflow-x-auto">
      <table className="border-separate border-spacing-0.5 text-sm">
        <thead>
          <tr>
            <th />
            {people.map((p) => (
              <th key={p.id} className="px-1 pb-1 text-xs font-normal text-muted">
                {p.name.split(" ")[0]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {people.map((row) => (
            <tr key={row.id}>
              <th className="pr-3 text-right text-xs font-normal text-muted">{row.name}</th>
              {people.map((col) => {
                if (row.id === col.id) return <td key={col.id} className="h-11 w-14" />;
                const p = pairOf(row.id, col.id);
                if (!p) {
                  return (
                    <td
                      key={col.id}
                      className="h-11 w-14 rounded bg-surface text-center text-muted"
                    >
                      ·
                    </td>
                  );
                }
                const k = step(p.diff);
                return (
                  <td
                    key={col.id}
                    title={`${row.name} & ${col.name}: ${p.diff.toFixed(1)} points apart on average over ${p.n} movie${p.n === 1 ? "" : "s"}`}
                    className={`h-11 w-14 rounded text-center tabular-nums ${k >= 3 ? "text-black" : "text-foreground"}`}
                    style={{
                      background: `color-mix(in oklab, var(--color-viz) ${STEPS[k] * 100}%, var(--color-surface))`,
                    }}
                  >
                    {p.diff.toFixed(1)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 flex items-center gap-2 text-xs text-muted">
        <span>4+ apart</span>
        {STEPS.map((v) => (
          <span
            key={v}
            className="h-3 w-6 rounded-sm"
            style={{
              background: `color-mix(in oklab, var(--color-viz) ${v * 100}%, var(--color-surface))`,
            }}
          />
        ))}
        <span>identical</span>
      </div>
    </div>
  );
}
