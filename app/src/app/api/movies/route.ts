import { enrichCard, getMovies, getTmdb } from "@/lib/data";
import { getIdToIndex } from "@/lib/engine";

/** GET /api/movies?ids=1,2,3 — enriched cards for arbitrary movie ids. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const idsParam = searchParams.get("ids") ?? "";
  const ids = idsParam
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n))
    .slice(0, 60);
  if (ids.length === 0) return Response.json({ results: [] });

  const [movies, tmdb, idToIndex] = await Promise.all([
    getMovies(),
    getTmdb(),
    getIdToIndex(),
  ]);
  const results = [];
  for (const id of ids) {
    const index = idToIndex.get(id);
    if (index !== undefined) results.push(enrichCard(movies, tmdb, index));
  }
  return Response.json({ results });
}
