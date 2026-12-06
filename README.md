# 🎬 Marquee

> *Tonight's feature.* — A hybrid movie recommendation engine with an
> Awwwards-grade cinematic UI. Trained on real user ratings, served instantly,
> hosted for free.

**🔴 Live: [marquee-nine.vercel.app](https://marquee-nine.vercel.app)**

**Marquee** recommends movies using three signals blended together:

| Model | Technique | Role |
|---|---|---|
| **Collaborative** | Item-item kNN — cosine similarity on user-mean-centered ratings | "People who loved X also loved Y" |
| **Content-based** | TF-IDF over genres + community tags · top-3-genre popularity ranker | "Similar vibe" shelves, cold start, genre & mood browsing |
| **SVD latent** | Matrix-factorization embeddings (32-dim) | Live taste-vector matching as you rate |

The final score is a hybrid blend (`0.45·CF + 0.40·SVD + 0.15·content`), and every
recommendation is **explainable** — *"Because you watched Inception."*

## Architecture

```
MovieLens ratings ──► Python pipeline (offline) ──► compact model artifacts
                                                        │
TMDB metadata ──────► enrichment script (one-time) ──►  │
                                                        ▼
                                        Next.js 15 on Vercel (free)
                                        ├─ static UI + API routes (~10 ms recs)
                                        └─ localStorage taste profile (no login, no DB)
```

The models are **precomputed**: a one-time Python build produces neighbor
matrices, TF-IDF vectors, and SVD embeddings. The Next.js app serves them from
static artifacts, so recommendations render in milliseconds with **zero cold
starts** — no Python server to keep alive, nothing to pay for.

## Evaluation

Dataset: [MovieLens ml-latest-small](https://grouplens.org/datasets/movielens/) —
100,836 ratings · 610 users · 9,742 movies · 98.3% sparse. Per-user random 80/20
split (seed 42), 604 users evaluated, relevance threshold ≥ 3.5, neighborhood k=20.

| Model | RMSE ↓ | Precision@10 ↑ | Recall@10 ↑ | NDCG@10 ↑ |
|---|---|---|---|---|
| Global mean *(baseline)* | 1.0442 | — | — | — |
| User mean *(baseline)* | 0.9429 | — | — | — |
| Popularity *(baseline)* | — | 0.108 | 0.073 | 0.130 |
| Content-based | — | 0.112 | 0.075 | 0.135 |
| Item-item CF | **0.9206** | 0.120 | 0.086 | 0.144 |
| SVD (32-dim) | **0.9187** | 0.133 | 0.098 | 0.176 |
| **Hybrid** | — | **0.154** | **0.112** | **0.198** |

The hybrid beats every individual model on every ranking metric — the textbook
result, achieved by blending complementary signals. Tuning journey (tie-breaking,
neighborhood size, scorer formulations) is documented in `ml/diagnostics/`.

## Repo layout

```
marquee/
├── ml/                     # offline ML pipeline (Python)
│   ├── pipeline.py         # train + evaluate + export artifacts
│   ├── enrich_tmdb.py      # one-time TMDB metadata fetch (Phase 2)
│   ├── setup_and_run.sh    # venv bootstrap + pipeline run
│   ├── diagnostics/        # tuning experiments that justify the final design
│   ├── data/               # raw MovieLens (gitignored — don't redistribute)
│   └── artifacts/          # committed model artifacts consumed by the app
└── app/                    # Next.js 15 web app (Phase 3+)
```

## Artifacts (what the app actually serves)

| File | Contents |
|---|---|
| `movies.json` | Catalog in matrix-index order — id, TMDB/IMDB ids, title, year, genres, ratings stats |
| `similar_cf.json.gz` | Top-40 collaborative neighbors per movie |
| `similar_content.json.gz` | Top-40 content-based neighbors per movie |
| `embeddings.f32` | Raw float32 item embeddings `(9,742 × 32)` — powers live taste matching |
| `catalogs.json` | Trending, top-rated, spotlight, by-genre and by-mood shelves |
| `tmdb.json.gz` | Posters, backdrops, trailers, cast, directors (keyed by TMDB id) — 100% poster coverage |
| `stats.json` | Dataset stats + evaluation metrics (surfaced in the app's About panel) |

## Run it

```bash
# 1. ML pipeline (one-time)
bash ml/setup_and_run.sh

# 2. TMDB enrichment (one-time, resumable)
TMDB_API_KEY=your_key python3 -u ml/enrich_tmdb.py

# 3. Web app
npx create-next-app@latest app --typescript --tailwind --app
npm run dev
```

## Credits & licenses

- Ratings data: **MovieLens** dataset by [GroupLens Research](https://grouplens.org/datasets/movielens/) — used per their terms; not redistributed.
- Movie metadata & imagery: **[TMDB](https://www.themoviedb.org/)** — this product uses the TMDB API but is not endorsed or certified by TMDB.
