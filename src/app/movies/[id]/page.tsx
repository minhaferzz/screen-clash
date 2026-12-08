import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/group";
import { backdropUrl, posterUrl, profileUrl } from "@/lib/tmdb-images";
import { Nav } from "@/components/nav";
import { refreshMovie } from "../actions";
import { getQualityProfiles, getRadarrStatus } from "@/lib/radarr";
import { RadarrButton } from "@/components/radarr-button";
import { GroupBar } from "./group-bar";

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

  const radarrStatus = await getRadarrStatus(movie.tmdbId);
  const canRequest =
    membership.role === "admin" &&
    ["missing", "wanted", "unmonitored"].includes(radarrStatus.state);
  const radarrProfiles = canRequest ? await getQualityProfiles().catch(() => null) : null;

  const cast = credits.filter((c) => c.role === "cast");
  const directors = credits.filter((c) => c.role === "director");
  const backdrop = backdropUrl(movie.backdropPath);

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
        <main className="mx-auto w-full max-w-5xl px-6 py-10">
          <div className="mb-8">
            <GroupBar membership={membership} movieId={movie.id} tmdbId={movie.tmdbId} />
          </div>
          <div className="flex flex-col gap-8 sm:flex-row">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={posterUrl(movie.posterPath, "w500") ?? "/poster-missing.svg"}
              alt={movie.title}
              className="aspect-[2/3] w-56 shrink-0 self-start rounded-xl object-cover shadow-2xl shadow-black"
            />
            <div className="space-y-3">
              <h1 className="font-display text-6xl leading-none tracking-wide">
                {movie.title} <span className="text-muted">{movie.year}</span>
              </h1>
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
              <p className="max-w-prose leading-relaxed">{movie.overview}</p>
              <div className="flex flex-wrap items-start gap-3 pt-2">
                {movie.trailerKey && (
                  <a
                    href={`https://www.youtube.com/watch?v=${movie.trailerKey}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-primary"
                  >
                    ▶ Trailer
                  </a>
                )}
                <form action={refreshMovie.bind(null, movie.tmdbId, movie.id)}>
                  <button className="btn-ghost">Refresh from TMDB</button>
                </form>
                <RadarrButton
                  status={radarrStatus}
                  tmdbId={movie.tmdbId}
                  localId={movie.id}
                  canRequest={canRequest}
                  profiles={radarrProfiles?.profiles ?? []}
                  defaultProfileId={radarrProfiles?.defaultId ?? null}
                />
              </div>
            </div>
          </div>

          {cast.length > 0 && (
            <section className="mt-12">
              <h2 className="font-display text-3xl tracking-wide text-gold">Cast</h2>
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
