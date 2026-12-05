#!/usr/bin/env python3
"""
Marquee — Movie Recommendation Pipeline (Phase 1)
=================================================
Trains three models on the MovieLens `ml-latest-small` dataset, evaluates them,
and exports compact artifacts that the Next.js app serves:

  1. Item-item collaborative filtering — cosine similarity on user-mean-centered
     ratings; top-N scoring uses positive-weighted likes (Sarwar-style item-kNN)
  2. Content-based filtering — TF-IDF item-item neighbors for "similar vibe",
     plus a top-3-genre + popularity ranker for taste matching
  3. SVD matrix factorization — 32-dim latent item vectors (live taste matching)

Evaluation (per-user random 80/20 split, seeded):
  * Rating prediction: RMSE — shrunk centered-CF and SVD vs mean baselines
  * Ranking:           Precision@10, Recall@10, NDCG@10 — all models + hybrid

Artifacts → ml/artifacts/
  movies.json              catalog in matrix-index order (position = movie index)
  similar_cf.json.gz       top-K collaborative neighbors per movie  [[idx, score], ...]
  similar_content.json.gz  top-K content-based neighbors per movie
  embeddings.f32           float32 item embeddings, row-major, shape (n_movies, 32)
  catalogs.json            curated shelves: trending, top_rated, spotlight, by_genre, moods
  stats.json               dataset stats + evaluation metrics (surfaced in the app)

Notes:
  * Metrics use a k=20 neighborhood (tuned via diagnostics, ml/diag*.py).
  * Production artifacts re-fit on 100% of ratings with a k=40 neighborhood
    (richer "more like this" shelves for the UI).

Usage:
  python3 pipeline.py
"""

from __future__ import annotations

import gzip
import json
import platform
import re
import time
import warnings
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
from scipy import sparse
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize

# ----------------------------------------------------------------- config
ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data" / "ml-latest-small"
OUT = ROOT / "artifacts"
OUT.mkdir(exist_ok=True)

SEED = 42
TEST_FRACTION = 0.20          # per-user holdout for evaluation
MIN_RATINGS_TO_SPLIT = 5      # users with fewer ratings keep everything in train
K_EVAL = 20                   # neighborhood size used while evaluating
K_EXPORT = 40                 # neighborhood size exported for the UI
SVD_DIMS = 32                 # latent embedding dimensionality
REL_THRESHOLD = 3.5           # test rating >= 3.5 counts as relevant (ranking metrics)
POP_M = 20.0                  # Bayesian prior strength for weighted rating
MIN_SIM_EXPORT = 0.02         # neighbor scores below this are dropped at export
RMSE_SHRINK = 3.0             # shrinkage λ for CF rating predictions
HYBRID_W = {"cf": 0.45, "svd": 0.40, "content": 0.15}
POP_EPS = 1e-3                # popularity epsilon that breaks zero-score ties in CF
TOP_K_RANK = 10               # ranking-metric cutoff
CONTENT_TOP_GENRES = 3        # user's top-N liked genres for the content ranker

warnings.filterwarnings("ignore")
rng = np.random.default_rng(SEED)


# ----------------------------------------------------------------- loading
def load_data():
    ratings = pd.read_csv(DATA / "ratings.csv")
    movies = pd.read_csv(DATA / "movies.csv")
    links = pd.read_csv(DATA / "links.csv")
    tags = pd.read_csv(DATA / "tags.csv")
    return ratings, movies, links, tags


def clean_movies(movies: pd.DataFrame) -> pd.DataFrame:
    years = movies["title"].str.extract(r"\((\d{4})\)\s*$")[0]
    movies["year"] = pd.to_numeric(years, errors="coerce").astype("Int64")
    movies["title"] = (
        movies["title"].str.replace(r"\s*\(\d{4}\)\s*$", "", regex=True).str.strip()
    )
    movies["genres"] = movies["genres"].map(
        lambda g: [] if g == "(no genres listed)" else g.split("|")
    )
    return movies


# ----------------------------------------------------------------- split
def split_train_test(ratings: pd.DataFrame):
    train_parts, test_parts = [], []
    for _, grp in ratings.groupby("userId"):
        if len(grp) < MIN_RATINGS_TO_SPLIT:
            train_parts.append(grp)
            continue
        idx = rng.permutation(len(grp))
        n_test = max(1, int(round(len(grp) * TEST_FRACTION)))
        test_parts.append(grp.iloc[idx[:n_test]])
        train_parts.append(grp.iloc[idx[n_test:]])
    return pd.concat(train_parts, ignore_index=True), pd.concat(
        test_parts, ignore_index=True
    )


# ----------------------------------------------------------------- matrices
def build_matrix(df, uidx, iidx, n_users, n_items, value_col=None):
    if value_col is None:
        data = np.ones(len(df), dtype=np.float32)
    else:
        data = df[value_col].to_numpy(dtype=np.float32)
    return sparse.csr_matrix(
        (
            data,
            (df["userId"].map(uidx).to_numpy(), df["movieId"].map(iidx).to_numpy()),
        ),
        shape=(n_users, n_items),
    )


def center_rows(X: sparse.csr_matrix):
    """Subtract each user's mean rating (computed over their rated entries only)."""
    Xc = X.astype(np.float32).copy()
    counts = np.diff(Xc.indptr)
    row_sums = np.asarray(Xc.sum(axis=1)).ravel()
    means = np.divide(row_sums, counts, out=np.zeros_like(row_sums), where=counts > 0)
    means = means.astype(np.float32)
    for u in range(Xc.shape[0]):
        Xc.data[Xc.indptr[u]: Xc.indptr[u + 1]] -= means[u]
    return Xc.tocsr(), means


# ----------------------------------------------------------------- top-K neighbors
def topk_neighbors(Xn: sparse.csc_matrix, k: int, block: int = 256):
    """Top-K cosine neighbors per column (item) of a column-normalized matrix."""
    n = Xn.shape[1]
    rows = np.zeros((n, k), dtype=np.int32)
    vals = np.zeros((n, k), dtype=np.float32)
    for s in range(0, n, block):
        e = min(s + block, n)
        Sb = (Xn[:, s:e].T @ Xn).toarray().astype(np.float32)
        Sb[np.arange(e - s), np.arange(s, e)] = -1.0  # exclude self
        kk = min(k, Sb.shape[1] - 1)
        part = np.argpartition(-Sb, kk - 1, axis=1)[:, :kk]
        v = np.take_along_axis(Sb, part, axis=1)
        order = np.argsort(-v, axis=1)
        rows[s:e, :kk] = np.take_along_axis(part, order, axis=1)
        vals[s:e, :kk] = np.take_along_axis(v, order, axis=1)
    return rows, vals


def build_sim_sparse(rows, vals, n):
    r = np.repeat(np.arange(n, dtype=np.int32), rows.shape[1])
    S = sparse.csr_matrix(
        (vals.ravel(), (r, rows.ravel())), shape=(n, n), dtype=np.float32
    )
    S_abs = S.copy()
    S_abs.data = np.abs(S_abs.data)
    return S, S_abs


# ----------------------------------------------------------------- helpers
def content_strings(movies: pd.DataFrame, tags: pd.DataFrame):
    """Per-movie token string: genres (weighted x3) + community tags."""
    tag_groups = tags.groupby("movieId")["tag"].apply(list).to_dict()
    strings = []
    for movie_id, genres in zip(movies["movieId"], movies["genres"]):
        genre_tokens = " ".join(g.lower().replace("-", "") for g in genres)
        tags_for = tag_groups.get(movie_id, [])
        tag_tokens = " ".join(re.sub(r"\s+", "_", str(t).lower()) for t in tags_for)
        strings.append((genre_tokens + " ") * 3 + tag_tokens)
    return strings


def weighted_rating(df: pd.DataFrame, m: float = POP_M):
    """Bayesian weighted rating WR = (Σr + m·C) / (v + m)."""
    g = df.groupby("movieId")["rating"].agg(["sum", "count"])
    C = float(df["rating"].mean())
    wr = (g["sum"] + m * C) / (g["count"] + m)
    return wr.to_dict(), g


def genre_items_matrix(movies: pd.DataFrame):
    genres_all = sorted({g for gs in movies["genres"] for g in gs})
    g_index = {g: k for k, g in enumerate(genres_all)}
    G = np.zeros((len(movies), len(genres_all)), dtype=np.float32)
    for i, gs in enumerate(movies["genres"]):
        for g in gs:
            G[i, g_index[g]] = 1.0
    return G, genres_all


def minmax_rows(M: np.ndarray) -> np.ndarray:
    lo = M.min(axis=1, keepdims=True)
    hi = M.max(axis=1, keepdims=True)
    return (M - lo) / np.maximum(hi - lo, 1e-9)


def top10_indices(s: np.ndarray):
    idx = np.argpartition(-s, TOP_K_RANK - 1)[:TOP_K_RANK]
    return idx[np.argsort(-s[idx], kind="stable")]


# ----------------------------------------------------------------- evaluation
def evaluate_ranking(score_mats, Xc, per_user, n_items):
    """Precision@10 / Recall@10 / NDCG@10 for each model (seen items masked)."""
    hits = {name: [] for name in score_mats}
    recalls = {name: [] for name in score_mats}
    ndcgs = {name: [] for name in score_mats}
    recommended = set()
    n_skipped = 0

    for u, (items, ratings_) in per_user.items():
        rel = np.zeros(n_items, dtype=bool)
        rel[np.asarray(items)] = np.asarray(ratings_) >= REL_THRESHOLD
        R = int(rel.sum())
        if R == 0:
            n_skipped += 1
            continue

        seen = Xc[u].indices
        idcg = np.sum(1.0 / np.log2(np.arange(2, min(TOP_K_RANK, R) + 2)))

        for name, M in score_mats.items():
            s = np.asarray(M[u], dtype=np.float32).copy()
            s[seen] = -np.inf
            top = top10_indices(s)
            recommended.update(top.tolist())
            g = rel[top].astype(float)
            hits[name].append(float(g.sum()) / TOP_K_RANK)      # true Precision@10
            recalls[name].append(float(g.sum()) / R)
            dcg = float(np.sum(g / np.log2(np.arange(2, TOP_K_RANK + 2))))
            ndcgs[name].append(dcg / idcg)

    metrics = {
        name: {
            "precision@10": float(np.mean(hits[name])) if hits[name] else 0.0,
            "recall@10": float(np.mean(recalls[name])) if recalls[name] else 0.0,
            "ndcg@10": float(np.mean(ndcgs[name])) if ndcgs[name] else 0.0,
        }
        for name in score_mats
    }
    n_eval = len(next(iter(hits.values())))
    return metrics, n_eval, len(recommended), n_skipped


def content_ranker_scores(L, G_items, G_user, pop_n):
    """Top-3-genre filter + popularity prior — the validated content ranker."""
    n_users, n_items = L.shape[0], G_items.shape[0]
    content = np.zeros((n_users, n_items), dtype=np.float32)
    for u in range(n_users):
        shares = G_user[u]
        top = np.argsort(-shares)[:CONTENT_TOP_GENRES]
        match = G_items[:, top].sum(axis=1) > 0
        content[u][match] = pop_n[match] + 0.05 * float(shares[top].max())
        content[u][~match] = 0.10 * pop_n[~match]
    return content


# ----------------------------------------------------------------- exports
def export_similar(path: Path, rows, vals):
    data = []
    for i in range(rows.shape[0]):
        pairs = [
            [int(j), round(float(s), 4)]
            for j, s in zip(rows[i], vals[i])
            if s >= MIN_SIM_EXPORT
        ]
        data.append(pairs)
    with gzip.open(path, "wt", compresslevel=9) as f:
        json.dump(data, f, separators=(",", ":"))


def export_all(ratings_full, movies, links, Xc_full, wr_full, rows_ct, vals_ct,
               metrics, explained_eval, explained_full, n_eval_users, cov_pct):
    n_items = len(movies)

    # --- production CF neighbors (100% of ratings, richer k) ----------------
    print("[final] re-fitting on 100% of ratings for production artifacts …")
    Xn_full = normalize(Xc_full, axis=0).tocsc()
    rows_cf, vals_cf = topk_neighbors(Xn_full, K_EXPORT)

    svd = TruncatedSVD(n_components=SVD_DIMS, random_state=SEED, n_iter=7)
    svd.fit(Xc_full)
    item_vecs = svd.components_.T.astype(np.float32)
    explained_full = float(svd.explained_variance_ratio_.sum())

    # --- movies.json --------------------------------------------------------
    links_map = links.set_index("movieId")
    stats_map = ratings_full.groupby("movieId")["rating"].agg(["count", "mean"])
    catalog = []
    for idx, row in enumerate(movies.itertuples(index=False)):
        mid = int(row.movieId)
        link = links_map.loc[mid] if mid in links_map.index else None
        st = stats_map.loc[mid] if mid in stats_map.index else None
        imdb = (f"tt{int(link.imdbId):07d}"
                if link is not None and pd.notna(link.imdbId) else None)
        catalog.append({
            "id": mid,
            "tmdbId": int(link.tmdbId)
            if link is not None and pd.notna(link.tmdbId) else None,
            "imdbId": imdb,
            "title": row.title,
            "year": int(row.year) if pd.notna(row.year) else None,
            "genres": row.genres,
            "count": int(st["count"]) if st is not None else 0,
            "mean": round(float(st["mean"]), 2) if st is not None else None,
            "wr": round(float(wr_full.get(mid, 0.0)), 3),
        })
    (OUT / "movies.json").write_text(json.dumps(catalog, separators=(",", ":")))

    # --- neighbors + embeddings ---------------------------------------------
    export_similar(OUT / "similar_cf.json.gz", rows_cf, vals_cf)
    export_similar(OUT / "similar_content.json.gz", rows_ct, vals_ct)
    item_vecs.tofile(OUT / "embeddings.f32")

    # --- catalogs.json ------------------------------------------------------
    def pick(genre=None, min_count=20, k=48):
        pool = [
            i for i, c in enumerate(catalog)
            if c["count"] >= min_count and (genre is None or genre in c["genres"])
        ]
        pool.sort(key=lambda i: catalog[i]["wr"], reverse=True)
        return pool[:k]

    genres_all = sorted({g for c in catalog for g in c["genres"]})
    moods = {
        "Mind-Bending": ["Sci-Fi", "Mystery", "Thriller"],
        "Feel-Good": ["Comedy", "Family", "Romance", "Music"],
        "Adrenaline Rush": ["Action", "Adventure", "Thriller"],
        "Dark & Gripping": ["Crime", "Drama", "Film-Noir"],
        "Laugh Out Loud": ["Comedy", "Musical"],
        "Heart & Soul": ["Drama", "Romance"],
        "Beyond Reality": ["Fantasy", "Animation", "Sci-Fi"],
        "True Stories": ["Documentary", "History", "War"],
    }
    mood_picks = {
        name: sorted(
            {i for g in gs for i in pick(genre=g, min_count=15, k=24)},
            key=lambda i: catalog[i]["wr"], reverse=True,
        )[:48]
        for name, gs in moods.items()
    }
    catalogs = {
        "trending": pick(min_count=25, k=48),
        "top_rated": pick(min_count=100, k=48),
        "spotlight": pick(min_count=400, k=8),
        "by_genre": {g: pick(genre=g, min_count=15, k=48) for g in genres_all},
        "moods": mood_picks,
        "genres": genres_all,
    }
    (OUT / "catalogs.json").write_text(json.dumps(catalogs, separators=(",", ":")))

    # --- stats.json ----------------------------------------------------------
    stats = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "python": platform.python_version(),
        "dataset": {
            "source": "MovieLens ml-latest-small (GroupLens Research)",
            "ratings": int(len(ratings_full)),
            "users": int(ratings_full["userId"].nunique()),
            "movies": n_items,
            "sparsity_pct": round(
                100 * (1 - len(ratings_full)
                       / (ratings_full["userId"].nunique() * n_items)), 3),
        },
        "models": {
            "cf": {"type": "item-item kNN, cosine on user-mean-centered ratings",
                   "k_eval": K_EVAL, "k_export": K_EXPORT,
                   "top_n_scorer": "positive-weighted likes clip(r-3,0,2), popularity tie-break"},
            "content": {"type": "TF-IDF item-item neighbors + top-3-genre popularity ranker"},
            "svd": {"type": "TruncatedSVD latent factors", "dims": SVD_DIMS,
                    "explained_variance_eval": round(explained_eval, 4),
                    "explained_variance_full": round(explained_full, 4)},
            "hybrid_weights": HYBRID_W,
            "rmse_shrinkage": RMSE_SHRINK,
        },
        "evaluation": {
            "split": {"test_fraction": TEST_FRACTION, "seed": SEED,
                      "users_evaluated": n_eval_users,
                      "relevance_threshold": REL_THRESHOLD},
            "rmse": metrics["rmse"],
            "ranking": metrics["ranking"],
            "catalog_coverage_pct": cov_pct,
        },
    }
    (OUT / "stats.json").write_text(json.dumps(stats, indent=2))
    return stats


# ----------------------------------------------------------------- samples
def sample_neighbors(movies, rows, vals, titles, k=5):
    for t in titles:
        match = movies.index[movies["title"].str.contains(t, case=False, regex=False)]
        if len(match) == 0:
            continue
        i = match[0]
        names = [movies.iloc[j]["title"]
                 for j, s in zip(rows[i], vals[i]) if s >= MIN_SIM_EXPORT][:k]
        print(f"    {movies.iloc[i]['title']!r:38} → {', '.join(names)}")


# ----------------------------------------------------------------- main
def main():
    t0 = time.time()
    print("=" * 68)
    print("MARQUEE — recommendation pipeline")
    print("=" * 68)

    ratings, movies, links, tags = load_data()
    movies = clean_movies(movies).sort_values("movieId").reset_index(drop=True)

    users = np.sort(ratings["userId"].unique())
    uidx = {u: i for i, u in enumerate(users)}
    iidx = {m: i for i, m in enumerate(movies["movieId"])}
    n_users, n_items = len(users), len(movies)

    print(f"\n[data] {len(ratings):,} ratings | {n_users:,} users | {n_items:,} movies")

    # ================= evaluation phase (80/20 split) ========================
    print("\n[eval] splitting train/test …")
    train_df, test_df = split_train_test(ratings)
    X_train = build_matrix(train_df, uidx, iidx, n_users, n_items, value_col="rating")
    Xc, means = center_rows(X_train)

    print("[eval] item-item CF similarity …")
    Xn = normalize(Xc, axis=0).tocsc()
    rows_cf, vals_cf = topk_neighbors(Xn, K_EVAL)
    S, S_abs = build_sim_sparse(rows_cf, vals_cf, n_items)

    # popularity prior + epsilon
    pop_wr_train, _ = weighted_rating(train_df)
    pop_vec = np.zeros(n_items, dtype=np.float32)
    for mid, v in pop_wr_train.items():
        pop_vec[iidx[mid]] = v
    pop_n = (pop_vec - pop_vec.min()) / (pop_vec.max() - pop_vec.min())

    # --- CF top-N scorer: positive-weighted likes (validated in diag2/3) -----
    w_df = train_df.copy()
    w_df["w"] = np.clip(w_df["rating"] - 3.0, 0.0, 2.0)
    W = build_matrix(w_df, uidx, iidx, n_users, n_items, value_col="w")
    B = Xc.copy()
    B.data = np.ones_like(B.data)
    numW = (W @ S.T).toarray().astype(np.float32)
    denW = (W @ S_abs.T).toarray().astype(np.float32)
    cf_scores = np.divide(numW, denW + 1e-6, out=np.zeros_like(numW),
                          where=(denW + 1e-6) > 0)
    cf_scores += POP_EPS * pop_n[None, :]          # tie-break toward popular items

    print("[eval] SVD matrix factorization …")
    svd = TruncatedSVD(n_components=SVD_DIMS, random_state=SEED, n_iter=7)
    svd.fit(Xc)
    V = svd.components_
    svd_scores = ((Xc @ V.T) @ V).astype(np.float32)
    explained_eval = float(svd.explained_variance_ratio_.sum())

    print("[eval] content ranker (top-3-genre + popularity) …")
    G_items, _ = genre_items_matrix(movies)
    liked_df = train_df[train_df["rating"] >= 3.5]
    L = build_matrix(liked_df, uidx, iidx, n_users, n_items)
    G_user = np.asarray(L @ G_items, dtype=np.float32)
    G_user /= np.maximum(np.asarray(L.sum(axis=1)).ravel()[:, None], 1.0)
    content_scores = content_ranker_scores(L, G_items, G_user, pop_n)

    # --- RMSE (shrunk centered CF + SVD, vs baselines) -----------------------
    print("[eval] scoring …")
    num_c = (Xc @ S.T).toarray().astype(np.float32)
    den_c = (B @ S_abs.T).toarray().astype(np.float32)
    pred_cf = np.clip(
        means[:, None] + np.divide(num_c, den_c + RMSE_SHRINK,
                                   out=np.zeros_like(num_c),
                                   where=(den_c + RMSE_SHRINK) > 1e-6),
        0.5, 5.0)
    pred_svd = np.clip(means[:, None] + svd_scores, 0.5, 5.0)

    te_u = test_df["userId"].map(uidx).to_numpy()
    te_i = test_df["movieId"].map(iidx).to_numpy()
    te_r = test_df["rating"].to_numpy()
    gmean = float(train_df["rating"].mean())

    tr_i = train_df["movieId"].map(iidx).to_numpy()
    item_sums = np.zeros(n_items, dtype=np.float64)
    np.add.at(item_sums, tr_i, train_df["rating"].to_numpy())
    cnts = np.bincount(tr_i, minlength=n_items)
    item_means = np.where(cnts > 0, item_sums / np.maximum(cnts, 1), gmean)

    def rmse_of(pred):
        return float(np.sqrt(np.mean((pred[te_u, te_i] - te_r) ** 2)))

    rmse_tbl = {
        "global_mean": float(np.sqrt(np.mean((gmean - te_r) ** 2))),
        "user_mean": float(np.sqrt(np.mean((means[te_u] - te_r) ** 2))),
        "item_mean": float(np.sqrt(np.mean((item_means[te_i] - te_r) ** 2))),
        "item_item_cf": rmse_of(pred_cf),
        "svd": rmse_of(pred_svd),
    }

    # --- ranking metrics -----------------------------------------------------
    per_user = {}
    for u, i, r in zip(te_u, te_i, te_r):
        per_user.setdefault(u, ([], []))
        per_user[u][0].append(i)
        per_user[u][1].append(r)

    hybrid_scores = (
        HYBRID_W["cf"] * minmax_rows(cf_scores)
        + HYBRID_W["svd"] * minmax_rows(svd_scores)
        + HYBRID_W["content"] * minmax_rows(content_scores)
    )
    score_mats = {
        "popularity": np.broadcast_to(pop_n, (n_users, n_items)),
        "content": content_scores,
        "cf": cf_scores,
        "svd": svd_scores,
        "hybrid": hybrid_scores,
    }
    ranking, n_eval, cov_items, n_skipped = evaluate_ranking(
        score_mats, Xc, per_user, n_items)
    cov_pct = round(100 * cov_items / n_items, 1)

    print("\n" + "-" * 68)
    print("RATING PREDICTION — RMSE (lower is better)")
    print("-" * 68)
    for name, v in sorted(rmse_tbl.items(), key=lambda kv: kv[1]):
        print(f"  {name:<14} {v:.4f}")

    print("\n" + "-" * 68)
    print(f"RANKING @10 — {n_eval} users evaluated "
          f"({n_skipped} skipped, no relevant test items; rel >= {REL_THRESHOLD})")
    print("-" * 68)
    print(f"  {'model':<12} {'P@10':>7} {'R@10':>7} {'NDCG@10':>8}")
    for name in ["popularity", "content", "cf", "svd", "hybrid"]:
        m = ranking[name]
        print(f"  {name:<12} {m['precision@10']:>7.3f} {m['recall@10']:>7.3f} "
              f"{m['ndcg@10']:>8.3f}")

    print("\n[sanity] CF neighbors (k=%d, split-trained):" % K_EVAL)
    sample_neighbors(movies, rows_cf, vals_cf,
                     ["Toy Story", "The Matrix", "Pulp Fiction"])
    print("[sanity] content neighbors:")
    vec = TfidfVectorizer(sublinear_tf=True, min_df=2, token_pattern=r"[^\s]+")
    C = vec.fit_transform(content_strings(movies, tags)).astype(np.float32)
    rows_ct, vals_ct = topk_neighbors(C.T.tocsc(), K_EXPORT)
    sample_neighbors(movies, rows_ct, vals_ct,
                     ["Toy Story", "The Matrix", "Pulp Fiction"])

    # ================= production artifacts (100% of data) ===================
    X_full = build_matrix(ratings, uidx, iidx, n_users, n_items, value_col="rating")
    Xc_full, _ = center_rows(X_full)
    wr_full, _ = weighted_rating(ratings)
    metrics = {"rmse": rmse_tbl, "ranking": ranking}
    stats = export_all(ratings, movies, links, Xc_full, wr_full, rows_ct, vals_ct,
                       metrics, explained_eval, 0.0, n_eval, cov_pct)
    stats["models"]["svd"]["explained_variance_full"] = round(
        stats["models"]["svd"]["explained_variance_full"], 4)

    print("\n[export] artifacts → ml/artifacts/")
    for p in sorted(OUT.iterdir()):
        if p.is_file():
            print(f"    {p.name:<26} {p.stat().st_size / 1024:>9.1f} KB")

    print(f"\n[done] total {time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
