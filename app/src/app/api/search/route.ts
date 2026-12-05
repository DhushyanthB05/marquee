import { enrichCard, getMovies, getTmdb } from "@/lib/data";
import { searchMovieIndices } from "@/lib/engine";

/** GET /api/search?q=batman — title search ranked by weighted rating. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") ?? "";
  const indices = await searchMovieIndices(q);
  const [movies, tmdb] = await Promise.all([getMovies(), getTmdb()]);
  return Response.json({
    results: indices.map((i) => enrichCard(movies, tmdb, i)),
  });
}
