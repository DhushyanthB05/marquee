/**
 * Live recommendation engine.
 *
 * Mirrors the offline pipeline's validated scorers (see ml/pipeline.py and
 * ml/diagnostics/): item-item CF with positive-weighted likes + popularity
 * tie-break, SVD taste-vector matching with user-mean-centered weights, and a
 * top-3-genre + popularity content ranker — blended 0.45 / 0.40 / 0.15.
 */
import {
  getEmbeddings,
  getMovies,
  getSimilarCf,
  getTmdb,
  type NeighborIndex,
} from "./data";
import type { MovieRecord } from "./types";

export const DIMS = 32;
export const HYBRID_W = { cf: 0.45, svd: 0.4, content: 0.15 } as const;
const POP_EPS = 1e-3;

interface EngineCache {
  idToIndex?: Promise<Map<number, number>>;
  normEmb?: Promise<Float32Array>;
  popNorm?: Promise<Float32Array>;
  searchIndex?: Promise<SearchEntry[]>;
}

const g = globalThis as typeof globalThis & { __marqueeEngine?: EngineCache };
function cache(): EngineCache {
  return (g.__marqueeEngine ??= {});
}

interface SearchEntry {
  index: number;
  lower: string;
  wr: number;
}

export function getIdToIndex(): Promise<Map<number, number>> {
  const c = cache();
  return (c.idToIndex ??= getMovies().then((movies) => {
    const map = new Map<number, number>();
    for (let i = 0; i < movies.length; i++) map.set(movies[i].id, i);
    return map;
  }));
}

/** L2-normalized embeddings → cosine space (zero rows stay zero). */
export function normalizedEmbeddings(): Promise<Float32Array> {
  const c = cache();
  return (c.normEmb ??= getEmbeddings().then((raw) => {
    const n = raw.length / DIMS;
    const out = new Float32Array(raw.length);
    for (let i = 0; i < n; i++) {
      let norm = 0;
      for (let d = 0; d < DIMS; d++) {
        const v = raw[i * DIMS + d];
        norm += v * v;
      }
      norm = Math.sqrt(norm);
      if (norm > 1e-9) {
        for (let d = 0; d < DIMS; d++) out[i * DIMS + d] = raw[i * DIMS + d] / norm;
      }
    }
    return out;
  }));
}

/** Popularity prior: weighted rating min-maxed into [0, 1]. */
export function getPopNorm(): Promise<Float32Array> {
  const c = cache();
  return (c.popNorm ??= getMovies().then((movies) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const m of movies) {
      if (m.wr < lo) lo = m.wr;
      if (m.wr > hi) hi = m.wr;
    }
    const span = Math.max(hi - lo, 1e-9);
    const out = new Float32Array(movies.length);
    for (let i = 0; i < movies.length; i++) out[i] = (movies[i].wr - lo) / span;
    return out;
  }));
}

export function getSearchIndex(): Promise<SearchEntry[]> {
  const c = cache();
  return (c.searchIndex ??= getMovies().then((movies) =>
    movies.map((m, index) => ({
      index,
      lower: `${m.title} ${m.year ?? ""}`.toLowerCase(),
      wr: m.wr,
    })),
  ));
}

export async function searchMovieIndices(q: string, limit = 24): Promise<number[]> {
  const needle = q.trim().toLowerCase();
  if (needle.length < 2) return [];
  const entries = await getSearchIndex();
  const hits: SearchEntry[] = [];
  for (const e of entries) {
    if (e.lower.includes(needle)) hits.push(e);
  }
  hits.sort((a, b) => b.wr - a.wr);
  return hits.slice(0, limit).map((e) => e.index);
}

// ------------------------------------------------------------------ scoring

export interface RecommendOptions {
  /** movieId -> rating (0.5–5), string keys from JSON. */
  ratings: Record<string, number>;
  /** Restrict candidates to a single genre. */
  genre?: string | null;
  /** Restrict candidates to a mood's genre set. */
  moodGenres?: string[] | null;
  limit?: number;
}

export interface ScoredRec {
  index: number;
  score: number;
  reason: string | null;
}

interface Rated {
  j: number;
  r: number;
}

function parseRatings(
  ratings: Record<string, number>,
  idToIndex: Map<number, number>,
): Rated[] {
  const out: Rated[] = [];
  for (const [mid, r] of Object.entries(ratings)) {
    const j = idToIndex.get(Number(mid));
    if (j !== undefined && r > 0 && r <= 5) out.push({ j, r });
  }
  return out;
}

/**
 * Blend CF + SVD + content into a ranked, explainable shortlist.
 * Candidates exclude already-rated movies and movies without TMDB artwork.
 */
export async function recommend(opts: RecommendOptions): Promise<ScoredRec[]> {
  const [movies, emb, cfIdx, tmdb, pop, idToIndex] = await Promise.all([
    getMovies(),
    normalizedEmbeddings(),
    getSimilarCf(),
    getTmdb(),
    getPopNorm(),
    getIdToIndex(),
  ]);
  const n = movies.length;
  const rated = parseRatings(opts.ratings ?? {}, idToIndex);
  const limit = Math.min(Math.max(opts.limit ?? 24, 1), 60);

  const seen = new Uint8Array(n);
  for (const { j } of rated) seen[j] = 1;

  // user mean (for signed SVD weights)
  let mu = 0;
  for (const { r } of rated) mu += r;
  mu = rated.length ? mu / rated.length : 3.5;

  // positive weights for CF + content (clip(r-3, 0, 2)); weak-signal fallback
  const wCF = new Float32Array(n);
  for (const { j, r } of rated) wCF[j] = Math.min(Math.max(r - 3, 0), 2);
  let wSum = 0;
  for (const { j } of rated) wSum += wCF[j];
  if (wSum === 0) {
    for (const { j } of rated) wCF[j] = 0.5;
  }

  // ---- candidates --------------------------------------------------------
  const genreSet =
    opts.moodGenres && opts.moodGenres.length
      ? new Set(opts.moodGenres)
      : opts.genre
        ? new Set([opts.genre])
        : null;
  const cand: number[] = [];
  for (let i = 0; i < n; i++) {
    if (seen[i]) continue;
    const m = movies[i];
    if (m.tmdbId == null || !tmdb.get(m.tmdbId)?.poster) continue;
    if (genreSet && !m.genres.some((gr) => genreSet.has(gr))) continue;
    cand.push(i);
  }
  if (cand.length === 0) return [];
  const inCand = new Uint8Array(n);
  for (const i of cand) inCand[i] = 1;

  // ---- CF: candidate-side accumulation over neighbor lists ---------------
  const cfRaw = new Float32Array(n);
  const cfDen = new Float32Array(n);
  const bestW = new Float32Array(n);
  const bestJ = new Int32Array(n).fill(-1);
  for (const i of cand) {
    for (let t = cfIdx.offs[i]; t < cfIdx.offs[i + 1]; t++) {
      const j = cfIdx.nidx[t];
      const w = wCF[j];
      if (w <= 0) continue;
      const s = cfIdx.nval[t];
      const contrib = w * s;
      cfRaw[i] += contrib;
      cfDen[i] += w * Math.abs(s);
      if (contrib > bestW[i]) {
        bestW[i] = contrib;
        bestJ[i] = j;
      }
    }
    if (cfDen[i] > 1e-6) cfRaw[i] /= cfDen[i];
    cfRaw[i] += POP_EPS * pop[i];
  }

  // ---- SVD: signed taste vector ------------------------------------------
  const taste = new Float32Array(DIMS);
  for (const { j, r } of rated) {
    const w = r - mu;
    if (w === 0) continue;
    for (let d = 0; d < DIMS; d++) taste[d] += w * emb[j * DIMS + d];
  }
  let tn = 0;
  for (let d = 0; d < DIMS; d++) tn += taste[d] * taste[d];
  tn = Math.sqrt(tn);
  const svdRaw = new Float32Array(n);
  if (tn > 1e-9) {
    for (const i of cand) {
      let dot = 0;
      for (let d = 0; d < DIMS; d++) dot += taste[d] * emb[i * DIMS + d];
      svdRaw[i] = dot / tn;
    }
  }

  // ---- content: top-3-genre + popularity ---------------------------------
  const contentRaw = new Float32Array(n);
  {
    const shares = new Map<string, number>();
    for (const { j, r } of rated) {
      const w = Math.min(Math.max(r - 3, 0), 2);
      if (w <= 0) continue;
      for (const gr of movies[j].genres) {
        shares.set(gr, (shares.get(gr) ?? 0) + w);
      }
    }
    const total = [...shares.values()].reduce((a, b) => a + b, 0);
    if (total > 0) {
      for (const [k, v] of shares) shares.set(k, v / total);
      const top3 = [...shares.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
      const top3Set = new Set(top3.map(([gr]) => gr));
      const maxTop = Math.max(...top3.map(([, v]) => v));
      for (const i of cand) {
        contentRaw[i] = movies[i].genres.some((gr) => top3Set.has(gr))
          ? pop[i] + 0.05 * maxTop
          : 0.1 * pop[i];
      }
    } else {
      for (const i of cand) contentRaw[i] = pop[i];
    }
  }

  // ---- hybrid: min-max within candidates, then blend ---------------------
  const mm = (src: Float32Array): Float32Array => {
    const out = new Float32Array(n);
    let lo = Infinity;
    let hi = -Infinity;
    for (const i of cand) {
      if (src[i] < lo) lo = src[i];
      if (src[i] > hi) hi = src[i];
    }
    const span = Math.max(hi - lo, 1e-9);
    for (const i of cand) out[i] = (src[i] - lo) / span;
    return out;
  };

  const cfN = mm(cfRaw);
  const svdN = mm(svdRaw);
  const ctN = mm(contentRaw);
  const blended = new Float32Array(n);
  for (const i of cand) {
    blended[i] =
      HYBRID_W.cf * cfN[i] + HYBRID_W.svd * svdN[i] + HYBRID_W.content * ctN[i];
  }

  cand.sort((a, b) => blended[b] - blended[a]);
  return cand.slice(0, limit).map((i) => {
    const j = bestJ[i];
    let reason: string | null = null;
    if (j >= 0) {
      reason = `Because you rated ${movies[j].title}`;
    } else if (svdN[i] > 0.75) {
      reason = "Matches your taste profile";
    }
    return { index: i, score: blended[i], reason };
  });
}
