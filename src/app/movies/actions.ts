"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin, requireMember } from "@/lib/group";
import { requestMovie } from "@/lib/radarr";
import { cacheMovie } from "@/lib/movies";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";

/** From search: save to the group's library and open the movie. */
export async function addMovie(tmdbId: number) {
  const { user, group } = await requireMember();
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) throw new Error("Bad TMDB id");
  const id = await cacheMovie(tmdbId);
  await db
    .insert(schema.libraryItems)
    .values({ groupId: group.id, movieId: id, addedBy: user.id })
    .onConflictDoNothing();
  revalidatePath("/movies");
  redirect(`/movies/${id}`);
}

/** From the home page's search: open a movie's page (fetching it from TMDB if we've never
 * seen it) without adding it to the library. Its page has "Add to library". */
export async function openMovie(tmdbId: number) {
  await requireMember();
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) throw new Error("Bad TMDB id");
  redirect(`/movies/${await cacheMovie(tmdbId)}`);
}

export async function addToLibrary(movieId: number): Promise<{ error?: string }> {
  const { user, group } = await requireMember();
  if (!Number.isInteger(movieId)) return { error: "Bad movie id" };
  await db
    .insert(schema.libraryItems)
    .values({ groupId: group.id, movieId, addedBy: user.id })
    .onConflictDoNothing();
  revalidatePath("/movies", "layout");
  return {};
}

export async function removeFromLibrary(movieId: number): Promise<{ error?: string }> {
  const { group } = await requireMember();
  await db
    .delete(schema.libraryItems)
    .where(
      and(eq(schema.libraryItems.groupId, group.id), eq(schema.libraryItems.movieId, movieId)),
    );
  revalidatePath("/movies", "layout");
  return {};
}

export async function refreshMovie(tmdbId: number, localId: number) {
  await requireMember();
  await cacheMovie(tmdbId, { force: true });
  revalidatePath(`/movies/${localId}`);
}

export type RadarrActionState = { ok: boolean; message: string } | null;

export async function sendToRadarr(
  tmdbId: number,
  localId: number,
  _prev: RadarrActionState,
  form: FormData,
): Promise<RadarrActionState> {
  await requireAdmin();
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) return { ok: false, message: "Bad TMDB id" };
  const rawProfile = form.get("profileId");
  const profileId = rawProfile ? Number(rawProfile) : undefined;
  if (profileId !== undefined && !Number.isInteger(profileId)) {
    return { ok: false, message: "Bad quality profile" };
  }
  try {
    const result = await requestMovie(tmdbId, profileId);
    revalidatePath(`/movies/${localId}`);
    revalidatePath("/night");
    return {
      ok: true,
      message:
        result === "added"
          ? "Added to Radarr — searching for a download."
          : result === "searching"
            ? "Already in Radarr — started a new search."
            : "Already downloaded.",
    };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Radarr request failed" };
  }
}
