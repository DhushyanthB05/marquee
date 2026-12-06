import type { MetadataRoute } from "next";
import { getCatalogs, getMovies } from "@/lib/data";

const BASE = "https://marquee-nine.vercel.app";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [movies, catalogs] = await Promise.all([getMovies(), getCatalogs()]);
  const indices = [...new Set([...catalogs.top_rated, ...catalogs.trending])];

  return [
    { url: BASE },
    { url: `${BASE}/watchlist` },
    { url: `${BASE}/about` },
    ...indices.slice(0, 500).map((index) => ({
      url: `${BASE}/movie/${movies[index]?.id ?? ""}`,
    })),
  ];
}
