/** Shared types for Marquee's data artifacts and API responses. */

export interface MovieRecord {
  id: number; // MovieLens movieId
  tmdbId: number | null;
  imdbId: string | null;
  title: string;
  year: number | null;
  genres: string[];
  count: number; // number of ratings
  mean: number | null; // mean rating
  wr: number; // Bayesian weighted rating
}

export interface TmdbCastMember {
  name: string;
  char: string;
  photo: string | null;
}

export interface TmdbRecord {
  poster: string | null;
  backdrop: string | null;
  overview: string;
  tagline: string;
  runtime: number | null;
  release: string;
  vote: number | null;
  votes: number | null;
  trailer: string;
  cast: TmdbCastMember[];
  director: string | null;
}

/** Poster- enriched card used across shelves and grids. */
export interface MovieCard {
  index: number;
  id: number;
  tmdbId: number | null;
  title: string;
  year: number | null;
  genres: string[];
  count: number;
  mean: number | null;
  wr: number;
  poster: string | null;
  backdrop: string | null;
  runtime: number | null;
  trailer: string;
}

export interface MovieDetail extends MovieCard {
  imdbId: string | null;
  overview: string;
  tagline: string;
  release: string;
  vote: number | null;
  votes: number | null;
  cast: TmdbCastMember[];
  director: string | null;
}

export interface Recommendation extends MovieCard {
  reason: string | null;
}

export interface Catalogs {
  trending: number[];
  top_rated: number[];
  spotlight: number[];
  by_genre: Record<string, number[]>;
  moods: Record<string, number[]>;
  genres: string[];
}

export interface Stats {
  generated_at: string;
  dataset: {
    source: string;
    ratings: number;
    users: number;
    movies: number;
    sparsity_pct: number;
  };
  models: Record<string, unknown>;
  evaluation: {
    split: Record<string, unknown>;
    rmse: Record<string, number>;
    ranking: Record<
      string,
      { "precision@10": number; "recall@10": number; "ndcg@10": number }
    >;
    catalog_coverage_pct: number;
  };
}

export interface RecsRequestBody {
  /** movieId -> rating (0.5–5). */
  ratings?: Record<string, number>;
  /** Restrict candidates to one genre. */
  genre?: string;
  /** Restrict candidates to a mood's genre set. */
  mood?: string;
  limit?: number;
}
