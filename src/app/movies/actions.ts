"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/group";
import { cacheMovie } from "@/lib/movies";

export async function addMovie(tmdbId: number) {
  await requireMember();
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) throw new Error("Bad TMDB id");
  const id = await cacheMovie(tmdbId);
  revalidatePath("/movies");
  redirect(`/movies/${id}`);
}

export async function refreshMovie(tmdbId: number, localId: number) {
  await requireMember();
  await cacheMovie(tmdbId, { force: true });
  revalidatePath(`/movies/${localId}`);
}
