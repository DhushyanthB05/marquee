/**
 * Data layer — loads the precomputed ML artifacts from `src/data/`.
 *
 * All artifacts are immutable for a given deployment, so everything is loaded
 * lazily once per server instance and memoized on `globalThis` (survives dev HMR).
 */
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import path from "node:path";

import type {
  Catalogs,
  MovieCard,
  MovieDetail,
  MovieRecord,
  Stats,
  TmdbRecord,
} from "./types";

const DATA_DIR = path.join(process.cwd(), "src", "data");

/** Compressed-sparse-row layout for the per-movie neighbor lists. */
export interface NeighborIndex {
  /** offs[i] .. offs[i+1] slice the neighbor arrays for movie index i. */
  offs: Int32Array;
  nidx: Int32Array;
  nval: Float32Array;
}

interface DataCache {
  movies?: Promise<MovieRecord[]>;
  tmdb?: Promise<Map<number, TmdbRecord>>;
  catalogs?: Promise<Catalogs>;
  stats?: Promise<Stats>;
  embeddings?: Promise<Float32Array>;
  similarCf?: Promise<NeighborIndex>;
  similarContent?: Promise<NeighborIndex>;
  /** Enriched shelves, cached forever (artifacts are immutable per deploy). */
  catalogsEnriched?: Promise<EnrichedCatalogs>;
}

const g = globalThis as typeof globalThis & { __marqueeData?: DataCache };
function cache(): DataCache {
  return (g.__marqueeData ??= {});
}

// ------------------------------------------------------------------ loaders

async function loadJson<T>(file: string): Promise<T> {
  return JSON.parse(await readFile(path.join(DATA_DIR, file), "utf8")) as T;
}

async function loadGzJson<T>(file: string): Promise<T> {
  const buf = await readFile(path.join(DATA_DIR, file));
  return JSON.parse(gunzipSync(buf).toString("utf8")) as T;
}

export function getMovies(): Promise<MovieRecord[]> {
  const c = cache();
  return (c.movies ??= loadJson<MovieRecord[]>("movies.json"));
}

export function getTmdb(): Promise<Map<number, TmdbRecord>> {
  const c = cache();
  return (c.tmdb ??= loadGzJson<Record<string, TmdbRecord>>("tmdb.json.gz").then(
    (raw) => {
      const map = new Map<number, TmdbRecord>();
      for (const [tmdbId, rec] of Object.entries(raw)) {
        map.set(Number(tmdbId), rec);
      }
      return map;
    },
  ));
}

export function getCatalogs(): Promise<Catalogs> {
  const c = cache();
  return (c.catalogs ??= loadJson<Catalogs>("catalogs.json"));
}

export function getStats(): Promise<Stats> {
  const c = cache();
  return (c.stats ??= loadJson<Stats>("stats.json"));
}

/** Raw float32 item embeddings, shape (n_movies × 32), row-major. */
export async function getEmbeddings(): Promise<Float32Array> {
  const c = cache();
  return (c.embeddings ??= readFile(path.join(DATA_DIR, "embeddings.f32")).then(
    (buf) => new Float32Array(
      buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
    ),
  ));
}

async function loadNeighbors(file: string): Promise<NeighborIndex> {
  const data = await loadGzJson<number[][][]>(file);
  const n = data.length;
  const offs = new Int32Array(n + 1);
  let total = 0;
  for (let i = 0; i < n; i++) {
    offs[i] = total;
    total += data[i].length;
  }
  offs[n] = total;
  const nidx = new Int32Array(total);
  const nval = new Float32Array(total);
  let t = 0;
  for (let i = 0; i < n; i++) {
    for (const [j, s] of data[i]) {
      nidx[t] = j;
      nval[t] = s;
      t++;
    }
  }
  return { offs, nidx, nval };
}

export function getSimilarCf(): Promise<NeighborIndex> {
  const c = cache();
  return (c.similarCf ??= loadNeighbors("similar_cf.json.gz"));
}

export function getSimilarContent(): Promise<NeighborIndex> {
  const c = cache();
  return (c.similarContent ??= loadNeighbors("similar_content.json.gz"));
}

// ------------------------------------------------------------------ joining

export function enrichCard(
  movies: MovieRecord[],
  tmdb: Map<number, TmdbRecord>,
  index: number,
): MovieCard {
  const m = movies[index];
  const t = m.tmdbId != null ? tmdb.get(m.tmdbId) : undefined;
  return {
    index,
    id: m.id,
    tmdbId: m.tmdbId,
    title: m.title,
    year: m.year,
    genres: m.genres,
    count: m.count,
    mean: m.mean,
    wr: m.wr,
    poster: t?.poster ?? null,
    backdrop: t?.backdrop ?? null,
    runtime: t?.runtime ?? null,
    trailer: t?.trailer ?? "",
  };
}

export function enrichDetail(
  movies: MovieRecord[],
  tmdb: Map<number, TmdbRecord>,
  index: number,
): MovieDetail {
  const m = movies[index];
  const t = (m.tmdbId != null ? tmdb.get(m.tmdbId) : undefined) ?? null;
  return {
    ...enrichCard(movies, tmdb, index),
    imdbId: m.imdbId,
    overview: t?.overview ?? "",
    tagline: t?.tagline ?? "",
    release: t?.release ?? "",
    vote: t?.vote ?? null,
    votes: t?.votes ?? null,
    cast: t?.cast ?? [],
    director: t?.director ?? null,
  };
}

/** Top-N neighbors of a movie from a CSR neighbor index. */
export function neighborsOf(
  nb: NeighborIndex,
  index: number,
  k: number,
): Array<{ index: number; score: number }> {
  const out: Array<{ index: number; score: number }> = [];
  const end = Math.min(nb.offs[index + 1], nb.offs[index] + k);
  for (let t = nb.offs[index]; t < end; t++) {
    out.push({ index: nb.nidx[t], score: nb.nval[t] });
  }
  return out;
}

export interface EnrichedCatalogs {
  genres: string[];
  trending: MovieCard[];
  top_rated: MovieCard[];
  spotlight: MovieCard[];
  by_genre: Record<string, MovieCard[]>;
  moods: Record<string, MovieCard[]>;
}

/**
 * Fully enriched catalogs (shelves of MovieCards), memoized for the
 * lifetime of the server instance.
 */
export function getCatalogsEnriched(): Promise<EnrichedCatalogs> {
  const c = cache();
  return (c.catalogsEnriched ??= (async () => {
    const [movies, tmdb, catalogs] = await Promise.all([
      getMovies(),
      getTmdb(),
      getCatalogs(),
    ]);
    const shelf = (idx: number[]) => idx.map((i) => enrichCard(movies, tmdb, i));
    return {
      genres: catalogs.genres,
      trending: shelf(catalogs.trending),
      top_rated: shelf(catalogs.top_rated),
      spotlight: shelf(catalogs.spotlight),
      by_genre: Object.fromEntries(
        Object.entries(catalogs.by_genre).map(([g, idx]) => [g, shelf(idx)]),
      ),
      moods: Object.fromEntries(
        Object.entries(catalogs.moods).map(([m, idx]) => [m, shelf(idx)]),
      ),
    };
  })());
}
