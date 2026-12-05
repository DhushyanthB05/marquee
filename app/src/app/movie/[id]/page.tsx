import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  enrichDetail,
  getMovies,
  getSimilarCf,
  getSimilarContent,
  getTmdb,
  neighborsOf,
} from "@/lib/data";
import { getIdToIndex } from "@/lib/engine";
import { tmdbImage } from "@/lib/tmdb";
import { DetailClient } from "@/components/DetailClient";
import type { MovieDetail } from "@/lib/types";

interface Props {
  params: Promise<{ id: string }>;
}

/** Detail page renders per-request (dynamic params + personalized UI). */
export const instant = false;

async function loadDetail(
  idRaw: string,
): Promise<{
  detail: MovieDetail;
  similarCf: MovieDetail[];
  similarContent: MovieDetail[];
} | null> {
  const movieId = Number(idRaw);
  if (!Number.isFinite(movieId)) return null;
  const [movies, idToIndex] = await Promise.all([getMovies(), getIdToIndex()]);
  const index = idToIndex.get(movieId);
  if (index === undefined) return null;

  const [tmdb, cf, content] = await Promise.all([
    getTmdb(),
    getSimilarCf(),
    getSimilarContent(),
  ]);
  const shelf = (nb: Awaited<ReturnType<typeof getSimilarCf>>) =>
    neighborsOf(nb, index, 12).map((n) =>
      enrichDetail(movies, tmdb, n.index),
    );

  return {
    detail: enrichDetail(movies, tmdb, index),
    similarCf: shelf(cf),
    similarContent: shelf(content),
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const data = await loadDetail(id);
  if (!data) return { title: "Film not found" };
  const { detail: m } = data;
  return {
    title: `${m.title}${m.year ? ` (${m.year})` : ""}`,
    description:
      m.overview.slice(0, 180) ||
      `Recommendations and details for ${m.title}.`,
    openGraph: m.poster
      ? { images: [tmdbImage(m.poster, "w780")!] }
      : undefined,
  };
}

export default async function MoviePage({ params }: Props) {
  const { id } = await params;
  const data = await loadDetail(id);
  if (!data) notFound();

  return (
    <DetailClient
      movie={data.detail}
      similarCf={data.similarCf}
      similarContent={data.similarContent}
    />
  );
}
