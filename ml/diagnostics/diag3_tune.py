#!/usr/bin/env python3
"""Diagnostic 3 — final tuning: CF k, SVD dims, content-with-prior, hybrid blends."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))

import numpy as np
import pandas as pd
from scipy import sparse
from sklearn.decomposition import TruncatedSVD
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

w_df = train_df.copy()
w_df["w"] = np.clip(w_df["rating"] - 3.0, 0.0, 2.0)
W = sparse.csr_matrix((w_df["w"].astype(np.float32),
                       (w_df["userId"].map(uidx), w_df["movieId"].map(iidx))),
                      shape=(n_u, n_i))
liked_df = train_df[train_df["rating"] >= 3.5]
L = sparse.csr_matrix((np.ones(len(liked_df), dtype=np.float32),
                       (liked_df["userId"].map(uidx), liked_df["movieId"].map(iidx))),
                      shape=(n_u, n_i))

pop_wr, _ = P.weighted_rating(train_df)
pop_vec = np.zeros(n_i, dtype=np.float32)
for mid, v in pop_wr.items():
    pop_vec[iidx[mid]] = v
pop_n = (pop_vec - pop_vec.min()) / (pop_vec.max() - pop_vec.min())

GENRES = sorted({g for gs in movies["genres"] for g in gs})
g_index = {g: k for k, g in enumerate(GENRES)}
G_items = np.zeros((n_i, len(GENRES)), dtype=np.float32)
for i, gs in enumerate(movies["genres"]):
    for g in gs:
        G_items[i, g_index[g]] = 1.0
G_user = np.asarray(L @ G_items, dtype=np.float32)
G_user /= np.maximum(np.asarray(L.sum(axis=1)).ravel()[:, None], 1)
ct_raw = G_user @ G_items.T
ct_n = (ct_raw - ct_raw.min(axis=1, keepdims=True)) / np.maximum(
    ct_raw.max(axis=1, keepdims=True) - ct_raw.min(axis=1, keepdims=True), 1e-9)

te_u = test_df["userId"].map(uidx).to_numpy()
te_i = test_df["movieId"].map(iidx).to_numpy()
te_r = test_df["rating"].to_numpy()
per = {}
for u, i, r in zip(te_u, te_i, te_r):
    per.setdefault(u, ([], []))
    per[u][0].append(i); per[u][1].append(r)

def eval_scores(scores, name):
    hs, ns = [], []
    S_mat = np.asarray(scores, dtype=np.float32)
    for u, (items, rs) in per.items():
        rel = np.zeros(n_i, bool)
        rel[np.asarray(items)] = np.asarray(rs) >= 3.5
        if rel.sum() == 0:
            continue
        s = S_mat[u].copy()
        s[Xc[u].indices] = -np.inf
        top = np.argpartition(-s, 9)[:10]
        g = rel[top].astype(float)
        hs.append(g.sum() / 10)
        dcg = float(np.sum(g / np.log2(np.arange(2, 12))))
        idcg = np.sum(1.0 / np.log2(np.arange(2, min(10, rel.sum()) + 2)))
        ns.append(dcg / idcg)
    print(f"  {name:<44} P@10={np.mean(hs):.3f}  NDCG@10={np.mean(ns):.3f}")

def mm_rows(M):
    return (M - M.min(axis=1, keepdims=True)) / np.maximum(
        M.max(axis=1, keepdims=True) - M.min(axis=1, keepdims=True), 1e-9)

print("CF k sweep (weight r-3, normalized):")
cf_by_k = {}
for k in (20, 40, 80, 120):
    Xn = normalize(Xc, axis=0).tocsc()
    rows_k, vals_k = P.topk_neighbors(Xn, k)
    S_k, S_abs_k = P.build_sim_sparse(rows_k, vals_k, n_i)
    num = (W @ S_k.T).toarray().astype(np.float32)
    den = (W @ S_abs_k.T).toarray().astype(np.float32)
    cf = np.divide(num, den + 1e-6, out=np.zeros_like(num), where=(den + 1e-6) > 0)
    cf_by_k[k] = cf
    eval_scores(cf + 1e-3 * pop_n, f"CF-D k={k}")

print("\nSVD dims sweep:")
svd_by_d = {}
for d in (32, 64, 96):
    svd = TruncatedSVD(n_components=d, random_state=42, n_iter=7)
    svd.fit(Xc)
    s = ((Xc @ svd.components_.T) @ svd.components_).astype(np.float32)
    svd_by_d[d] = s
    eval_scores(s, f"SVD dims={d}")

print("\nContent with popularity prior:")
eval_scores(0.5 * ct_n + 0.5 * pop_n[None, :], "C1 0.5*genre+0.5*pop")
eval_scores(ct_n * pop_n[None, :], "C2 genre x pop (multiplicative)")
eval_scores(ct_n * (0.25 + 0.75 * pop_n)[None, :], "C3 genre x (0.25+0.75pop)")

print("\nFinal hybrid candidates (k=80 / d=64 where available):")
cf80 = cf_by_k.get(80, cf_by_k[40])
sv64 = svd_by_d.get(64, svd_by_d[32])
cf80n, sv64n = mm_rows(cf80), mm_rows(sv64)
c1n = mm_rows(0.5 * ct_n + 0.5 * pop_n[None, :])
eval_scores(0.7 * cf80n + 0.3 * c1n, "H1 0.7cf80 + 0.3content1")
eval_scores(0.5 * cf80n + 0.2 * c1n + 0.3 * sv64n, "H2 0.5cf+0.2ct+0.3svd")
eval_scores(0.4 * cf80n + 0.15 * c1n + 0.45 * sv64n, "H3 0.4cf+0.15ct+0.45svd")
eval_scores(0.5 * cf80n + 0.5 * sv64n, "H4 0.5cf+0.5svd (no content)")
eval_scores(0.6 * cf80n + 0.1 * c1n + 0.3 * sv64n + eps_fix
            if (eps_fix := False) else 0.6 * cf80n + 0.1 * c1n + 0.3 * sv64n,
            "H5 0.6cf+0.1ct+0.3svd")
