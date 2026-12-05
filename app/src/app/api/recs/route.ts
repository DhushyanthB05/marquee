import { enrichCard, getMovies, getTmdb } from "@/lib/data";
import { recommend } from "@/lib/engine";
import { genresForMood } from "@/lib/moods";
import type { RecsRequestBody } from "@/lib/types";

/**
 * POST /api/recs — personalized hybrid recommendations.
 * Body: { ratings: {movieId: rating}, genre?, mood?, limit? }
 */
export async function POST(request: Request) {
  let body: RecsRequestBody;
  try {
    body = (await request.json()) as RecsRequestBody;
  } catch {
    return Response.json({ error: "invalid JSON body" }, { status: 400 });
  }

  const ratings = body.ratings ?? {};
  if (Object.keys(ratings).length === 0 && !body.genre && !body.mood) {
    return Response.json({ error: "no signal: need ratings, genre, or mood" }, {
      status: 400,
    });
  }

  const recs = await recommend({
    ratings,
    genre: body.genre ?? null,
    moodGenres: body.mood ? genresForMood(body.mood) : null,
    limit: body.limit,
  });

  const [movies, tmdb] = await Promise.all([getMovies(), getTmdb()]);
  return Response.json({
    results: recs.map((rec) => ({
      ...enrichCard(movies, tmdb, rec.index),
      reason: rec.reason,
    })),
  });
}
