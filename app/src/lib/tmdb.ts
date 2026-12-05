/** TMDB image CDN helpers (public CDN — no API key needed for images). */

const TMDB_IMG = "https://image.tmdb.org/t/p";

const SIZES = ["w92", "w154", "w185", "w342", "w500", "w780", "w1280"] as const;

export function tmdbImage(
  filePath: string | null | undefined,
  size: (typeof SIZES)[number] | "original",
): string | null {
  if (!filePath) return null;
  return `${TMDB_IMG}/${size}${filePath}`;
}
