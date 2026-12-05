#!/usr/bin/env python3
"""Diagnostic — why is CF ranking so weak? Compare top-N scoring variants."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))

import numpy as np
import pandas as pd
from scipy import sparse
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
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
B = Xc.copy(); B.data = np.ones_like(B.data)

liked_df = train_df[train_df["rating"] >= 3.5]
L = sparse.csr_matrix(
    (np.ones(len(liked_df), dtype=np.float32),
     (liked_df["userId"].map(uidx), liked_df["movieId"].map(iidx))),
    shape=(n_u, n_i))

print(f"train nnz={X.nnz:,} | liked nnz={L.nnz:,}")

# --- how bad is the tie problem in the current scorer? ---
den = (B @ S_abs.T).toarray().astype(np.float32)
num = (Xc @ S.T).toarray().astype(np.float32)
cur = np.divide(num, den, out=np.zeros_like(num), where=den > 1e-6)
cand_counts = []
zero_den = []
for u in range(n_u):
    seen = Xc[u].indices
    cand = np.ones(n_i, bool); cand[seen] = False
    cand_counts.append(cand.sum())
    zero_den.append(int(((den[u] <= 1e-6) & cand).sum()))
print(f"avg candidates/user: {np.mean(cand_counts):.0f} | with den==0: {np.mean(zero_den):.0f} "
      f"({100*np.mean(zero_den)/np.mean(cand_counts):.0f}% of candidates tie at 0.0)")

# --- evaluation harness (hits@10, seen-masked) ---
te_u = test_df["userId"].map(uidx).to_numpy()
te_i = test_df["movieId"].map(iidx).to_numpy()
te_r = test_df["rating"].to_numpy()
per = {}
for u, i, r in zip(te_u, te_i, te_r):
    per.setdefault(u, ([], []))
    per[u][0].append(i); per[u][1].append(r)

def eval_scores(scores, name):
    hs, ps = [], []
    for u, (items, rs) in per.items():
        rel = np.zeros(n_i, bool)
        rel[np.asarray(items)] = np.asarray(rs) >= 3.5
        if rel.sum() == 0:
            continue
        s = scores[u].astype(np.float32).copy()
        s[Xc[u].indices] = -np.inf
        top = np.argpartition(-s, 9)[:10]
        h = float(rel[top].sum()); hs.append(h); ps.append(h / 10)
    print(f"  {name:<34} hits@10={np.mean(hs):.3f}  P@10={np.mean(ps):.3f}")

print("\nCF ranking variants:")
eval_scores(cur, "A centered num/den (current)")
sh = np.divide(num, den + 3.0, out=np.zeros_like(num), where=(den + 3.0) > 0)
eval_scores(sh, "A' centered num/(den+3) shrinkage")
numL = (L @ S.T).toarray().astype(np.float32)
denL = (L @ S_abs.T).toarray().astype(np.float32)
eval_scores(numL, "B binary-liked sum sim (Sarwar)")
bn = np.divide(numL, denL, out=np.zeros_like(numL), where=denL > 1e-6)
eval_scores(bn, "C binary-liked normalized")
w_df = train_df.copy()
w_df["w"] = np.clip(w_df["rating"] - 3.0, 0.0, 2.0)
W = sparse.csr_matrix((w_df["w"].astype(np.float32),
                       (w_df["userId"].map(uidx), w_df["movieId"].map(iidx))),
                      shape=(n_u, n_i))
numW = (W @ S.T).toarray().astype(np.float32)
denW = (W @ S_abs.T).toarray().astype(np.float32)
wn = np.divide(numW, denW + 1e-6, out=np.zeros_like(numW), where=(denW + 1e-6) > 0)
eval_scores(wn, "D weight (r-3)+ normalized")

print("\nContent ranking variants:")
vec = TfidfVectorizer(sublinear_tf=True, min_df=2, token_pattern=r"[^\s]+")
C = vec.fit_transform(P.content_strings(movies, tags)).astype(np.float32)
Pc = normalize(Xc @ C, axis=1)
eval_scores((Pc @ C.T).toarray(), "E centered profile (current)")
Pl = normalize(L @ C, axis=1)
eval_scores((Pl @ C.T).toarray(), "F liked-only profile")
Wl = normalize(W @ C, axis=1)
eval_scores((Wl @ C.T).toarray(), "G (r-3)-weighted profile")

print("\nSVD reference:")
svd = TruncatedSVD(n_components=32, random_state=42, n_iter=7)
svd.fit(Xc)
eval_scores(((Xc @ svd.components_.T) @ svd.components_), "H svd reconstruction")
