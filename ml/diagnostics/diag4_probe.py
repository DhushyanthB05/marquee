#!/usr/bin/env python3
"""Diagnostic 4 — is the content scorer broken or genuinely weak? Print, don't guess."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))

import numpy as np
import pandas as pd
from scipy import sparse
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
ct_raw = (G_user @ G_items.T).astype(np.float32)

print(f"ct_raw row0: min={ct_raw[0].min():.3f} max={ct_raw[0].max():.3f} "
      f"unique={len(np.unique(ct_raw[0]))} of {n_i}")
print(f"pop_n: min={pop_n.min():.3f} max={pop_n.max():.3f}")

te_u = test_df["userId"].map(uidx).to_numpy()
te_i = test_df["movieId"].map(iidx).to_numpy()
te_r = test_df["rating"].to_numpy()
per = {}
for u, i, r in zip(te_u, te_i, te_r):
    per.setdefault(u, ([], []))
    per[u][0].append(i); per[u][1].append(r)

def p_at_10(scores, name, ascending=False):
    hs = []
    S_mat = np.asarray(scores, dtype=np.float32)
    for u, (items, rs) in per.items():
        rel = np.zeros(n_i, bool)
        rel[np.asarray(items)] = np.asarray(rs) >= 3.5
        if rel.sum() == 0:
            continue
        s = S_mat[u].copy()
        s[Xc[u].indices] = -np.inf
        top = np.argsort(s if ascending else -s, kind="stable")[:10]
        hs.append(rel[top].sum() / 10)
    print(f"  {name:<40} P@10={np.mean(hs):.3f}")

print("\nprobes:")
p_at_10(ct_raw, "content DESC")
p_at_10(ct_raw, "content ASC (inversion check)", ascending=True)
p_at_10(pop_n[None, :] + np.zeros((n_u, 1)), "popularity alone")
p_at_10(ct_raw + pop_n[None, :], "content + pop (raw sum)")
p_at_10(ct_raw * pop_n[None, :], "content x pop (raw product)")
p_at_10(0.5 * ct_raw / max(ct_raw.max(), 1) + 0.5 * pop_n[None, :],
        "0.5*ct_scaled + 0.5*pop")

# concrete example
u = 0
items, rs = per[u]
liked_titles = [movies.iloc[i]["title"] for i, r in zip(items, rs) if r >= 4.0][:5]
print(f"\nuser 0 likes (sample): {', '.join(liked_titles)}")
top_ct = np.argsort(-ct_raw[u])[:10]
print("content top-10:",
      [(movies.iloc[j]['title'], round(float(ct_raw[u, j]), 2)) for j in top_ct])
top_pop = np.argsort(-pop_n)[:10]
print("pop top-3:", [movies.iloc[j]['title'] for j in top_pop[:3]])
