/** Safe to import from client components. */
export type PosterSize = "w92" | "w185" | "w342" | "w500" | "w780" | "original";
export type ProfileSize = "w45" | "w185" | "h632" | "original";
export type BackdropSize = "w780" | "w1280" | "original";

const BASE = "https://image.tmdb.org/t/p";

export function posterUrl(path: string | null | undefined, size: PosterSize = "w342") {
  return path ? `${BASE}/${size}${path}` : null;
}

export function profileUrl(path: string | null | undefined, size: ProfileSize = "w185") {
  return path ? `${BASE}/${size}${path}` : null;
}

export function backdropUrl(path: string | null | undefined, size: BackdropSize = "w1280") {
  return path ? `${BASE}/${size}${path}` : null;
}
