import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/group";
import { backdropUrl, posterUrl, profileUrl } from "@/lib/tmdb-images";
import { Nav } from "@/components/nav";
import { addToLibrary, refreshMovie, removeFromLibrary } from "../actions";
import { nominate, withdrawNomination } from "@/app/night/actions";
import { getQualityProfiles, getRadarrStatus } from "@/lib/radarr";
import { RadarrButton } from "@/components/radarr-button";
import { ActionButton } from "@/components/action-button";
import { SubmitButton } from "@/components/submit-button";
import { WheelIcon } from "@/components/wheel-icon";
import { StatusTags, getGroupStatus, radarrTag } from "./group-status";

export default async function MoviePage({ params }: PageProps<"/movies/[id]">) {
  const membership = await requireMember();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();

  const movie = await db.query.movies.findFirst({
    where: eq(schema.movies.id, id),
    columns: { raw: false },
  });
  if (!movie) notFound();

  const credits = await db
    .select({
      role: schema.movieCredits.role,
      character: schema.movieCredits.character,
      name: schema.people.name,
      profilePath: schema.people.profilePath,
      personId: schema.people.id,
    })
    .from(schema.movieCredits)
    .innerJoin(schema.people, eq(schema.people.id, schema.movieCredits.personId))
    .where(eq(schema.movieCredits.movieId, id))
    .orderBy(asc(schema.movieCredits.order));

  const [radarrStatus, group] = await Promise.all([
    getRadarrStatus(movie.tmdbId),
    getGroupStatus(membership, movie.id),
  ]);
  const canRequest =
    membership.role === "admin" &&
    ["missing", "wanted", "unmonitored"].includes(radarrStatus.state);
  const radarrProfiles = canRequest ? await getQualityProfiles().catch(() => null) : null;

  const cast = credits.filter((c) => c.role === "cast");
  const directors = credits.filter((c) => c.role === "director");
  const backdrop = backdropUrl(movie.backdropPath);
  const rTag = radarrTag(radarrStatus);
  const tags = rTag ? [...group.tags, rTag] : group.tags;
  // Quiet, rarely needed actions: text buttons after the real ones.
  const quiet = "px-1 py-1.5 text-sm text-muted transition hover:text-foreground";

  return (
    <>
      <Nav membership={membership} />
      <div className="relative">
        {backdrop && (
          <div
            className="absolute inset-0 -z-10 h-[420px] bg-cover bg-center opacity-25 [mask-image:linear-gradient(to_bottom,black,transparent)]"
            style={{ backgroundImage: `url(${backdrop})` }}
          />
        )}
        <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
          <div className="flex flex-col gap-5 sm:flex-row sm:gap-8">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={posterUrl(movie.posterPath, "w500") ?? "/poster-missing.svg"}
              alt={movie.title}
              className="aspect-[2/3] w-36 shrink-0 sm:w-56 self-start rounded-xl object-cover shadow-2xl shadow-black"
            />
            <div className="space-y-3">
              <h1 className="font-display text-4xl leading-none tracking-wide sm:text-5xl lg:text-6xl">
                {movie.title} <span className="text-muted">{movie.year}</span>
              </h1>
              <StatusTags tags={tags} />
              {movie.tagline && <p className="italic text-gold">{movie.tagline}</p>}
              <p className="text-sm text-muted">
                {[
                  movie.runtime ? `${movie.runtime} min` : null,
                  movie.genres.join(", "),
                  movie.tmdbRating ? `TMDB ${movie.tmdbRating.toFixed(1)}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {directors.length > 0 && (
                <p className="text-sm">Directed by {directors.map((d) => d.name).join(", ")}</p>
              )}
              {/* Everything you can do with this movie, most important first. */}
              <div className="flex flex-wrap items-start gap-2 pt-2">
                {group.nominate && (
                  <ActionButton
                    wrapperClassName="flex w-full flex-col sm:w-auto"
                    action={nominate.bind(null, group.nominate.cycleId, movie.tmdbId)}
                    className="btn-primary whitespace-nowrap"
                  >
                    <WheelIcon />
                    {group.nominate.label}
                  </ActionButton>
                )}
                {group.withdrawId !== null && (
                  <ActionButton
                    action={withdrawNomination.bind(null, group.withdrawId)}
                    className="btn-secondary px-3 py-1.5 text-sm"
                  >
                    Withdraw nomination
                  </ActionButton>
                )}
                {movie.trailerKey && (
                  <a
                    href={`https://www.youtube.com/watch?v=${movie.trailerKey}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-secondary px-3 py-1.5 text-sm"
                  >
                    ▶ Trailer
                  </a>
                )}
                {!group.inLibrary && (
                  <ActionButton
                    action={addToLibrary.bind(null, movie.id)}
                    className="btn-secondary px-3 py-1.5 text-sm"
                  >
                    ＋ Add to library
                  </ActionButton>
                )}
                {canRequest && (
                  <RadarrButton
                    tmdbId={movie.tmdbId}
                    localId={movie.id}
                    again={radarrStatus.state !== "missing"}
                    profiles={radarrProfiles?.profiles ?? []}
                    defaultProfileId={
                      "profileId" in radarrStatus
                        ? radarrStatus.profileId
                        : (radarrProfiles?.defaultId ?? null)
                    }
                  />
                )}
                <form action={refreshMovie.bind(null, movie.tmdbId, movie.id)}>
                  <SubmitButton
                    className={quiet}
                    pendingLabel="Refreshing…"
                    doneLabel="Refreshed ✓"
                  >
                    Refresh from TMDB
                  </SubmitButton>
                </form>
                {group.inLibrary && (
                  <ActionButton
                    action={removeFromLibrary.bind(null, movie.id)}
                    className={quiet}
                    confirm="Remove this movie from the group library?"
                  >
                    Remove from library
                  </ActionButton>
                )}
              </div>
              {group.note && <p className="text-xs text-muted">{group.note}</p>}
              <p className="max-w-prose pt-2 leading-relaxed">{movie.overview}</p>
            </div>
          </div>

          {cast.length > 0 && (
            <section className="mt-12">
              <h2 className="font-display text-2xl tracking-wide text-gold sm:text-3xl">Cast</h2>
              <ul className="mt-4 grid grid-cols-3 gap-4 sm:grid-cols-5 md:grid-cols-7">
                {cast.map((c) => (
                  <li key={c.personId} className="text-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={profileUrl(c.profilePath) ?? "/poster-missing.svg"}
                      alt=""
                      className="mx-auto aspect-square w-20 rounded-full object-cover"
                    />
                    <p className="mt-1 text-sm leading-tight">{c.name}</p>
                    <p className="text-xs leading-tight text-muted">{c.character}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </main>
      </div>
    </>
  );
}
