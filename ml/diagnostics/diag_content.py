#!/usr/bin/env python3
"""Diagnostic 2 — robust content-based ranking + hybrid blends."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))

import numpy as np
import pandas as pd
from scipy import sparse
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import CountVectorizer, TfidfVectorizer
from sklearn.preprocessing import normalize

import pipeline as P

ratings, movies, links, tags = P.load_data()
movies = P.clean_movies(movies).sort_values("movieId").reset_index(drop=True)
users = np.sort(ratings["userId"].unique())
uidx = {u: i for i, u in enumerate(users)}
iidx = {m: i for i, m in enumerate(movies["movieId"])}
n_u, n_i = len(users), len(movies)

train_df, test_df = P.split_train_test(ratings)
X = P.build_matrix(train_df, uidx, iidx, n_u, n_i)
Xc, means = P.center_rows(X)
Xn = normalize(Xc, axis=0).tocsc()
rows, vals = P.topk_neighbors(Xn, P.K_NEIGHBORS)
S, S_abs = P.build_sim_sparse(rows, vals, n_i)

w_df = train_df.copy()
w_df["w"] = np.clip(w_df["rating"] - 3.0, 0.0, 2.0)
W = sparse.csr_matrix((w_df["w"].astype(np.float32),
                       (w_df["userId"].map(uidx), w_df["movieId"].map(iidx))),
                      shape=(n_u, n_i))
numW = (W @ S.T).toarray().astype(np.float32)
denW = (W @ S_abs.T).toarray().astype(np.float32)
cf = np.divide(numW, denW + 1e-6, out=np.zeros_like(numW), where=(denW + 1e-6) > 0)

pop_wr, _ = P.weighted_rating(train_df)
pop_vec = np.zeros(n_i, dtype=np.float32)
for mid, v in pop_wr.items():
    pop_vec[iidx[mid]] = v
pop_norm = (pop_vec - pop_vec.min()) / (pop_vec.max() - pop_vec.min())

svd = TruncatedSVD(n_components=32, random_state=42, n_iter=7)
svd.fit(Xc)
svd_scores = ((Xc @ svd.components_.T) @ svd.components_).astype(np.float32)

# ---------------- content variants ----------------
GENRES = sorted({g for gs in movies["genres"] for g in gs})
g_index = {g: k for k, g in enumerate(GENRES)}
G_items = np.zeros((n_i, len(GENRES)), dtype=np.float32)
for i, gs in enumerate(movies["genres"]):
    for g in gs:
        G_items[i, g_index[g]] = 1.0

liked_df = train_df[train_df["rating"] >= 3.5]
L = sparse.csr_matrix((np.ones(len(liked_df), dtype=np.float32),
                       (liked_df["userId"].map(uidx), liked_df["movieId"].map(iidx))),
                      shape=(n_u, n_i))

# H4: genre-share taste profile
G_user = np.asarray(L @ G_items, dtype=np.float32)
liked_counts = np.asarray(L.sum(axis=1)).ravel()
G_user = G_user / np.maximum(liked_counts[:, None], 1)
content_genre = G_user @ G_items.T

# H1: binary count-vector profile on genres+tags
vec_bin = CountVectorizer(binary=True, min_df=3, token_pattern=r"[^\s]+")
Cb = vec_bin.fit_transform(P.content_strings(movies, tags)).astype(np.float32)
content_bin = normalize(L @ Cb, axis=1) @ Cb.T

# H3: TF-IDF but rare tokens suppressed
vec_t = TfidfVectorizer(sublinear_tf=True, min_df=20, token_pattern=r"[^\s]+")
Ct = vec_t.fit_transform(P.content_strings(movies, tags)).astype(np.float32)
content_tfidf20 = normalize(L @ Ct, axis=1) @ Ct.T

# ---------------- eval ----------------
te_u = test_df["userId"].map(uidx).to_numpy()
te_i = test_df["movieId"].map(iidx).to_numpy()
te_r = test_df["rating"].to_numpy()
per = {}
for u, i, r in zip(te_u, te_i, te_r):
    per.setdefault(u, ([], []))
    per[u][0].append(i); per[u][1].append(r)

def eval_scores(scores, name):
    hs, ns = [], []
    for u, (items, rs) in per.items():
        rel = np.zeros(n_i, bool)
        rel[np.asarray(items)] = np.asarray(rs) >= 3.5
        if rel.sum() == 0:
            continue
        s = np.asarray(scores[u], dtype=np.float32).copy()
        s[Xc[u].indices] = -np.inf
        top = np.argpartition(-s, 9)[:10]
        g = rel[top].astype(float)
        hs.append(g.sum() / 10)
        dcg = float(np.sum(g / np.log2(np.arange(2, 12))))
        idcg = np.sum(1.0 / np.log2(np.arange(2, min(10, rel.sum()) + 2)))
        ns.append(dcg / idcg)
    print(f"  {name:<40} P@10={np.mean(hs):.3f}  NDCG@10={np.mean(ns):.3f}")

def mm(x):
    lo, hi = x.min(), x.max()
    return np.zeros_like(x) if hi - lo < 1e-9 else (x - lo) / (hi - lo)

print("Content variants (seen-masked):")
eval_scores(content_genre, "H4 genre-share profile")
eval_scores(content_bin.toarray(), "H1 binary count profile")
eval_scores(content_tfidf20.toarray(), "H3 tfidf min_df=20 profile")
eval_scores(pop_norm[None, :] + np.zeros((n_u, 1)), "(popularity ref)")

print("\nWith popularity tie-break epsilon (1e-3 * pop_norm):")
eps = 1e-3 * pop_norm
eval_scores(cf + eps, "CF-D + eps")
eval_scores(content_genre + eps, "H4 + eps")

print("\nHybrids (all seen-masked):")
cf_n = np.array([mm(np.where(np.isinf(-np.inf), 0, cf[u])[Xc[u].indices.size and ~np.isin(np.arange(n_i), Xc[u].indices)] if False else cf[u]) for u in range(n_u)])
# simpler: minmax over full row (seen masked at rank time anyway)
cf_n = (cf - cf.min(axis=1, keepdims=True)) / np.maximum(
    cf.max(axis=1, keepdims=True) - cf.min(axis=1, keepdims=True), 1e-9)
ct_n = (content_genre - content_genre.min(axis=1, keepdims=True)) / np.maximum(
    content_genre.max(axis=1, keepdims=True) - content_genre.min(axis=1, keepdims=True), 1e-9)
sv_n = (svd_scores - svd_scores.min(axis=1, keepdims=True)) / np.maximum(
    svd_scores.max(axis=1, keepdims=True) - svd_scores.min(axis=1, keepdims=True), 1e-9)
eval_scores(0.65 * cf_n + 0.35 * ct_n, "hybrid 0.65cf+0.35content")
eval_scores(0.55 * cf_n + 0.25 * ct_n + 0.20 * sv_n, "hybrid 0.55cf+0.25ct+0.20svd")
eval_scores(0.45 * cf_n + 0.20 * ct_n + 0.35 * sv_n, "hybrid 0.45cf+0.20ct+0.35svd")
eval_scores(cf_n, "cf_n alone (norm)")
eval_scores(sv_n, "svd_n alone (norm)")
