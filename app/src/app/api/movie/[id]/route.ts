import {
  enrichDetail,
  getMovies,
  getSimilarCf,
  getSimilarContent,
  getTmdb,
  neighborsOf,
} from "@/lib/data";
import { getIdToIndex } from "@/lib/engine";

/**
 * GET /api/movie/[id] — full detail (TMDB join) plus both neighbor shelves.
 * `id` is the MovieLens movieId.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const movieId = Number(id);
  const movies = await getMovies();
  const idToIndex = await getIdToIndex();
  const index = idToIndex.get(movieId);
  if (index === undefined) {
    return Response.json({ error: "movie not found" }, { status: 404 });
  }

  const [tmdb, cf, content] = await Promise.all([
    getTmdb(),
    getSimilarCf(),
    getSimilarContent(),
  ]);

  const detail = enrichDetail(movies, tmdb, index);
  const shelf = (nb: Awaited<ReturnType<typeof getSimilarCf>>, k: number) =>
    neighborsOf(nb, index, k).map((n) => ({
      ...enrichDetail(movies, tmdb, n.index),
      similarity: Number(n.score.toFixed(4)),
    }));

  return Response.json({
    movie: detail,
    similar_cf: shelf(cf, 12),
    similar_content: shelf(content, 12),
  });
}
