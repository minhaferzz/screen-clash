import "server-only";

/**
 * Thin Radarr v3 client. Set RADARR_URL and RADARR_API_KEY to enable.
 * Optional: RADARR_ROOT_FOLDER (path) and RADARR_QUALITY_PROFILE (name or id);
 * otherwise Radarr's first root folder and first quality profile are used.
 */

export function radarrConfigured() {
  return Boolean(process.env.RADARR_URL && process.env.RADARR_API_KEY);
}

async function radarr<T>(path: string, init: RequestInit = {}, timeoutMs = 8000): Promise<T> {
  const base = process.env.RADARR_URL?.replace(/\/+$/, "");
  const key = process.env.RADARR_API_KEY;
  if (!base || !key) throw new Error("Radarr is not configured");
  const res = await fetch(`${base}/api/v3${path}`, {
    ...init,
    headers: { "x-api-key": key, "content-type": "application/json", accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Radarr ${res.status} on ${path}${body ? `: ${body.slice(0, 200)}` : ""}`);
  }
  return res.json() as Promise<T>;
}

type RadarrMovie = {
  id: number;
  tmdbId: number;
  title: string;
  monitored: boolean;
  hasFile: boolean;
  qualityProfileId: number;
  [k: string]: unknown;
};

export type RadarrStatus =
  | { state: "off" }
  | { state: "error"; message: string }
  | { state: "missing" }
  | { state: "unmonitored"; radarrId: number; profileId: number }
  | { state: "wanted"; radarrId: number; profileId: number }
  | { state: "downloading"; radarrId: number; progress: number | null }
  | { state: "downloaded"; radarrId: number };

async function findMovie(tmdbId: number) {
  const list = await radarr<RadarrMovie[]>(`/movie?tmdbId=${tmdbId}`);
  return list.find((m) => m.tmdbId === tmdbId) ?? null;
}

export async function getRadarrStatus(tmdbId: number): Promise<RadarrStatus> {
  if (!radarrConfigured()) return { state: "off" };
  try {
    const movie = await findMovie(tmdbId);
    if (!movie) return { state: "missing" };
    if (movie.hasFile) return { state: "downloaded", radarrId: movie.id };
    const queue = await radarr<{ size: number; sizeleft: number }[]>(
      `/queue/details?movieId=${movie.id}`,
    );
    if (queue.length > 0) {
      const { size, sizeleft } = queue[0];
      const progress = size > 0 ? Math.round(((size - sizeleft) / size) * 100) : null;
      return { state: "downloading", radarrId: movie.id, progress };
    }
    return movie.monitored
      ? { state: "wanted", radarrId: movie.id, profileId: movie.qualityProfileId }
      : { state: "unmonitored", radarrId: movie.id, profileId: movie.qualityProfileId };
  } catch (e) {
    return { state: "error", message: e instanceof Error ? e.message : String(e) };
  }
}

async function pickRootFolder() {
  const wanted = process.env.RADARR_ROOT_FOLDER;
  const folders = await radarr<{ path: string }[]>("/rootfolder");
  if (wanted) {
    const match = folders.find((f) => f.path.replace(/\/+$/, "") === wanted.replace(/\/+$/, ""));
    if (!match) throw new Error(`Radarr has no root folder "${wanted}"`);
    return match.path;
  }
  if (!folders[0]) throw new Error("Radarr has no root folders set up");
  return folders[0].path;
}

export type QualityProfile = { id: number; name: string };

/** Radarr's quality profiles, plus the default from RADARR_QUALITY_PROFILE (else the first). */
export async function getQualityProfiles(): Promise<{
  profiles: QualityProfile[];
  defaultId: number | null;
}> {
  const all = await radarr<QualityProfile[]>("/qualityprofile");
  const profiles = all.map(({ id, name }) => ({ id, name }));
  const wanted = process.env.RADARR_QUALITY_PROFILE?.toLowerCase();
  if (wanted) {
    const match = profiles.find((p) => String(p.id) === wanted || p.name.toLowerCase() === wanted);
    if (!match) {
      throw new Error(`Radarr has no quality profile "${process.env.RADARR_QUALITY_PROFILE}"`);
    }
    return { profiles, defaultId: match.id };
  }
  return { profiles, defaultId: profiles[0]?.id ?? null };
}

async function pickQualityProfile(requested?: number) {
  const { profiles, defaultId } = await getQualityProfiles();
  if (requested !== undefined) {
    if (!profiles.some((p) => p.id === requested)) {
      throw new Error(`Radarr has no quality profile ${requested}`);
    }
    return requested;
  }
  if (defaultId === null) throw new Error("Radarr has no quality profiles");
  return defaultId;
}

/**
 * Make sure Radarr has the movie, monitored, and is looking for a release.
 * New movies are added with an immediate search; existing ones get monitored and searched.
 */
export async function requestMovie(
  tmdbId: number,
  profileId?: number,
): Promise<"added" | "searching" | "have"> {
  const existing = await findMovie(tmdbId);
  if (existing) {
    if (existing.hasFile) return "have";
    const qualityProfileId =
      profileId === undefined ? existing.qualityProfileId : await pickQualityProfile(profileId);
    if (!existing.monitored || existing.qualityProfileId !== qualityProfileId) {
      await radarr(`/movie/${existing.id}`, {
        method: "PUT",
        body: JSON.stringify({ ...existing, monitored: true, qualityProfileId }),
      });
    }
    await radarr("/command", {
      method: "POST",
      body: JSON.stringify({ name: "MoviesSearch", movieIds: [existing.id] }),
    });
    return "searching";
  }

  const [lookup, rootFolderPath, qualityProfileId] = await Promise.all([
    radarr<Record<string, unknown>>(`/movie/lookup/tmdb?tmdbId=${tmdbId}`),
    pickRootFolder(),
    pickQualityProfile(profileId),
  ]);
  await radarr(
    "/movie",
    {
      method: "POST",
      body: JSON.stringify({
        ...lookup,
        tmdbId,
        qualityProfileId,
        rootFolderPath,
        monitored: true,
        minimumAvailability: "released",
        addOptions: { searchForMovie: true, monitor: "movieOnly" },
      }),
    },
    15000,
  );
  return "added";
}
