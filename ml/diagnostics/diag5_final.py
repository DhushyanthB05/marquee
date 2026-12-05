#!/usr/bin/env python3
"""Diagnostic 5 — validate the FINAL scorer designs before patching pipeline.py."""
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

K = 20
Xn = normalize(Xc, axis=0).tocsc()
rows, vals = P.topk_neighbors(Xn, K)
S, S_abs = P.build_sim_sparse(rows, vals, n_i)

w_df = train_df.copy()
w_df["w"] = np.clip(w_df["rating"] - 3.0, 0.0, 2.0)
W = sparse.csr_matrix((w_df["w"].astype(np.float32),
                       (w_df["userId"].map(uidx), w_df["movieId"].map(iidx))),
                      shape=(n_u, n_i))
B = Xc.copy(); B.data = np.ones_like(B.data)
numW = (W @ S.T).toarray().astype(np.float32)
denW = (W @ S_abs.T).toarray().astype(np.float32)
cf = np.divide(numW, denW + 1e-6, out=np.zeros_like(numW), where=(denW + 1e-6) > 0)
cf += 1e-3 * 0  # placeholder; epsilon applied below with pop

pop_wr, _ = P.weighted_rating(train_df)
pop_vec = np.zeros(n_i, dtype=np.float32)
for mid, v in pop_wr.items():
    pop_vec[iidx[mid]] = v
pop_n = (pop_vec - pop_vec.min()) / (pop_vec.max() - pop_vec.min())
cf = cf + 1e-3 * pop_n[None, :]

svd = TruncatedSVD(n_components=32, random_state=42, n_iter=7)
svd.fit(Xc)
svd_scores = ((Xc @ svd.components_.T) @ svd.components_).astype(np.float32)

# ---- FINAL content scorer: top-3-genre filter + popularity ----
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
G_user = np.asarray(L @ G_items, dtype=np.float32)
G_user /= np.maximum(np.asarray(L.sum(axis=1)).ravel()[:, None], 1)

content = np.zeros((n_u, n_i), dtype=np.float32)
for u in range(n_u):
    shares = G_user[u]
    top3 = np.argsort(-shares)[:3]
    mask = G_items[:, top3].sum(axis=1) > 0          # candidate in any top-3 genre
    content[u][mask] = pop_n[mask] + 0.05 * shares[top3].max()
    content[u][~mask] = 0.10 * pop_n[~mask]          # outside taste: popularity only

# ---- RMSE (shrunk centered CF + SVD) ----
num_c = (Xc @ S.T).toarray().astype(np.float32)
den_c = (B @ S_abs.T).toarray().astype(np.float32)
pred_cf = np.clip(means[:, None] + np.divide(num_c, den_c + 3.0,
                  out=np.zeros_like(num_c), where=(den_c + 3.0) > 1e-6), 0.5, 5.0)
pred_svd = np.clip(means[:, None] + svd_scores, 0.5, 5.0)
te_u = test_df["userId"].map(uidx).to_numpy()
te_i = test_df["movieId"].map(iidx).to_numpy()
te_r = test_df["rating"].to_numpy()
print(f"RMSE  cf(shrunk λ=3)={np.sqrt(np.mean((pred_cf[te_u, te_i] - te_r) ** 2)):.4f}  "
      f"svd={np.sqrt(np.mean((pred_svd[te_u, te_i] - te_r) ** 2)):.4f}  "
      f"user_mean={np.sqrt(np.mean((means[te_u] - te_r) ** 2)):.4f}")

# ---- ranking eval ----
per = {}
for u, i, r in zip(te_u, te_i, te_r):
    per.setdefault(u, ([], []))
    per[u][0].append(i); per[u][1].append(r)

def mm_rows(M):
    return (M - M.min(axis=1, keepdims=True)) / np.maximum(
        M.max(axis=1, keepdims=True) - M.min(axis=1, keepdims=True), 1e-9)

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
    print(f"  {name:<36} P@10={np.mean(hs):.3f}  NDCG@10={np.mean(ns):.3f}")

print("\nFINAL ranking table:")
eval_scores(pop_n[None, :] + np.zeros((n_u, 1)), "popularity")
eval_scores(content, "content (top3-genre + popularity)")
eval_scores(cf, "collaborative (item-kNN k=20)")
eval_scores(svd_scores, "svd (32-dim)")
cfn, svn, ctn = mm_rows(cf), mm_rows(svd_scores), mm_rows(content)
eval_scores(0.40 * cfn + 0.45 * svn + 0.15 * ctn, "HYBRID 0.40cf+0.45svd+0.15ct")
eval_scores(0.45 * cfn + 0.40 * svn + 0.15 * ctn, "HYBRID 0.45cf+0.40svd+0.15ct")
