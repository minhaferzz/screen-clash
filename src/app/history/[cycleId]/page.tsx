import Link from "next/link";
import { SELECTORS, isSelectorId, selectorOf } from "@/lib/selectors";
import { Avatar } from "@/components/avatar";
import { getGameStory } from "@/lib/history-games";
import { SelectorIcon } from "@/components/selector-icon";
import { BackLink } from "@/components/back-link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/group";
import { getNight } from "@/lib/history";
import { backdropUrl, posterUrl } from "@/lib/tmdb-images";
import { Nav } from "@/components/nav";
import { ActionButton } from "@/components/action-button";
import { setAttendance } from "../actions";
import { ReviewForm } from "./review-form";
import { HowWeGotHere } from "./how-we-got-here";

export default async function NightPage({ params }: PageProps<"/history/[cycleId]">) {
  const membership = await requireMember();
  const cycleId = Number((await params).cycleId);
  if (!Number.isInteger(cycleId)) notFound();
  const night = await getNight(membership, cycleId);
  if (!night) notFound();

  const { cycle } = night;
  const story = await getGameStory(cycle);
  const game = isSelectorId(cycle.selector) ? SELECTORS[cycle.selector] : null;
  const movie = (await db.query.movies.findFirst({
    where: eq(schema.movies.id, cycle.winnerMovieId!),
    columns: { raw: false },
  }))!;
  const cast = await db
    .select({
      id: schema.people.id,
      name: schema.people.name,
      character: schema.movieCredits.character,
    })
    .from(schema.movieCredits)
    .innerJoin(schema.people, eq(schema.people.id, schema.movieCredits.personId))
    .where(and(eq(schema.movieCredits.movieId, movie.id), eq(schema.movieCredits.role, "cast")))
    .orderBy(asc(schema.movieCredits.order));

  const { user, role } = membership;
  const presentOf = (id: number) => night.attendees.find((a) => a.userId === id)?.present;
  const backdrop = backdropUrl(movie.backdropPath);

  return (
    <>
      <Nav membership={membership} />
      <div className="relative">
        {backdrop && (
          <div
            className="absolute inset-0 -z-10 h-[380px] bg-cover bg-center opacity-25 [mask-image:linear-gradient(to_bottom,black,transparent)]"
            style={{ backgroundImage: `url(${backdrop})` }}
          />
        )}
        <main className="mx-auto w-full max-w-5xl space-y-8 px-4 py-6 sm:space-y-10 sm:px-6 sm:py-10">
          <BackLink href="/history">Watch log</BackLink>

          <header className="flex flex-col gap-6 sm:flex-row">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={posterUrl(movie.posterPath, "w342") ?? "/poster-missing.svg"}
              alt=""
              className="aspect-[2/3] w-32 shrink-0 sm:w-44 self-start rounded-xl object-cover shadow-2xl shadow-black"
            />
            <div className="space-y-2">
              <p className="text-sm uppercase tracking-widest text-gold">
                Movie night
                {cycle.status === "scheduled" && " · coming up"}
              </p>
              <h1 className="font-display text-4xl leading-none tracking-wide sm:text-5xl lg:text-6xl">
                <Link href={`/movies/${movie.id}`} className="hover:underline">
                  {movie.title}
                </Link>{" "}
                <span className="text-muted">{movie.year}</span>
              </h1>
              <p className="text-muted">
                {cycle.watchDate ? formatDate(cycle.watchDate) : "Date not set"}
                {night.pickedBy
                  ? ` · nominated by ${night.pickedBy}`
                  : " · not one of the nominees"}
              </p>
              {cycle.overrideReason ? (
                <p className="text-sm text-muted">
                  Overrode {selectorOf(cycle).noun}: &ldquo;{cycle.overrideReason}&rdquo;
                </p>
              ) : (
                game && (
                  <p className="flex items-center gap-1.5 text-sm text-muted">
                    <SelectorIcon id={game.id} className="size-4 text-gold" />
                    Picked by {game.name}
                  </p>
                )
              )}
              {night.avgRating !== null ? (
                <p className="pt-2">
                  <span className="font-display text-4xl text-gold sm:text-5xl">
                    {night.avgRating.toFixed(1)}
                  </span>
                  <span className="text-muted"> / 10 group average</span>
                </p>
              ) : (
                night.othersCount > 0 && (
                  <p className="pt-2 text-sm text-muted">
                    🔒 {night.othersCount} rating{night.othersCount === 1 ? "" : "s"} in. Rate it to
                    see the group&apos;s score.
                  </p>
                )
              )}
            </div>
          </header>

          <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
            <div className="space-y-8">
              <section className="card p-5">
                <h2 className="font-display text-2xl tracking-wide text-gold sm:text-3xl">
                  {night.mine?.rating != null ? "Your review" : "Rate it"}
                </h2>
                {night.myAttendance === false ? (
                  <p className="mt-2 text-sm text-muted">
                    You marked that you missed this one.{" "}
                    <ActionButton
                      action={setAttendance.bind(null, cycle.id, user.id, true)}
                      className="underline"
                    >
                      Actually, I was there
                    </ActionButton>
                  </p>
                ) : (
                  <ReviewForm
                    cycleId={cycle.id}
                    cast={cast.map((c) => ({
                      id: c.id,
                      label:
                        c.character && !c.character.startsWith("(")
                          ? `${c.name} (${c.character})`
                          : c.name,
                    }))}
                    initial={{
                      rating: night.mine?.rating ?? null,
                      notes: night.mine?.notes ?? "",
                      favPersonId: night.mine?.favPersonId ?? null,
                      favQuote: night.mine?.favQuote ?? "",
                    }}
                  />
                )}
              </section>

              <section>
                <h2 className="font-display text-2xl tracking-wide text-gold sm:text-3xl">
                  The group says
                </h2>
                {night.othersHidden ? (
                  <div className="card mt-3 p-5 text-muted">
                    🔒{" "}
                    {night.othersCount === 0
                      ? "Nobody else has reviewed it yet."
                      : `${night.othersCount} review${night.othersCount === 1 ? " is" : "s are"} waiting.`}{" "}
                    They unlock once you&apos;ve rated it, so nobody sways anybody.
                    {night.myAttendance !== false && (
                      <div className="mt-3">
                        <ActionButton
                          action={setAttendance.bind(null, cycle.id, user.id, false)}
                          className="text-sm underline"
                          confirm="Mark that you missed this movie night? You'll see everyone's reviews."
                        >
                          I missed this one
                        </ActionButton>
                      </div>
                    )}
                  </div>
                ) : night.others.length === 0 ? (
                  <p className="mt-2 text-muted">Nobody else has reviewed it yet.</p>
                ) : (
                  <ul className="mt-3 space-y-3">
                    {night.others.map((r) => (
                      <li key={r.userId} className="card p-4">
                        <div className="flex items-baseline justify-between">
                          <p className="flex items-center gap-2 font-semibold">
                            <Avatar userId={r.userId} name={r.name} url={r.avatarUrl} />
                            {r.name}
                          </p>
                          {r.rating !== null && (
                            <p className="font-display text-2xl text-gold sm:text-3xl">
                              {r.rating}
                              <span className="text-base text-muted">/10</span>
                            </p>
                          )}
                        </div>
                        {r.notes && <p className="mt-1 whitespace-pre-line">{r.notes}</p>}
                        {(r.favPerson || r.favQuote) && (
                          <div className="mt-2 space-y-1 text-sm text-muted">
                            {r.favPerson && <p>⭐ Favorite performance: {r.favPerson}</p>}
                            {r.favQuote && <p>💬 &ldquo;{r.favQuote}&rdquo;</p>}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <aside className="min-w-0 space-y-6">
              <section className="card p-4">
                <h2 className="font-display text-2xl tracking-wide text-gold">Who was there</h2>
                <ul className="mt-2 space-y-1.5 text-sm">
                  {night.members.map((m) => {
                    const p = presentOf(m.id);
                    const canEdit = m.id === user.id || role === "admin";
                    return (
                      <li key={m.id} className="flex items-center justify-between gap-2">
                        <span
                          className={`flex min-w-0 items-center gap-2 ${p === false ? "text-muted line-through" : ""}`}
                        >
                          <Avatar
                            userId={m.id}
                            name={m.name}
                            url={m.avatarUrl}
                            size="xs"
                            className={p === true ? "" : "opacity-40"}
                          />
                          <span className="truncate">{m.name}</span>
                          {p === true && <span className="text-emerald-300">✓</span>}
                        </span>
                        {canEdit && (
                          <span className="flex gap-2 text-xs">
                            {p !== true && (
                              <ActionButton
                                action={setAttendance.bind(null, cycle.id, m.id, true)}
                                className="text-muted underline hover:text-foreground"
                              >
                                here
                              </ActionButton>
                            )}
                            {p !== false && (
                              <ActionButton
                                action={setAttendance.bind(null, cycle.id, m.id, false)}
                                className="text-muted underline hover:text-foreground"
                              >
                                missed it
                              </ActionButton>
                            )}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>

              <HowWeGotHere
                selector={cycle.selector}
                mode={cycle.selectorMode}
                nominees={night.nominees}
                spins={night.spins.length}
                story={story}
              />
            </aside>
          </div>
        </main>
      </div>
    </>
  );
}

function formatDate(d: string) {
  return new Date(`${d}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}
