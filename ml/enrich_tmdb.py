#!/usr/bin/env python3
"""
Marquee — Phase 2: TMDB metadata enrichment (one-time build step)
=================================================================
Fetches posters, backdrops, overviews, trailers, cast and directors for every
MovieLens movie that has a TMDB id (via links.csv), caches one JSON file per
movie under ml/artifacts/tmdb/, then merges everything into a single
ml/artifacts/tmdb.json.gz that the Next.js app reads.

* Stdlib only (no third-party packages) → runs with plain `python3`.
* Resumable: existing cache files are skipped, so it can be re-run safely.
* Politeness: honors 429 Retry-After, bounded concurrency.

Usage:
  TMDB_API_KEY=xxxx python3 enrich_tmdb.py
"""

from __future__ import annotations

import csv
import gzip
import json
import os
import random
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data" / "ml-latest-small"
CACHE = ROOT / "artifacts" / "tmdb"
MERGED = ROOT / "artifacts" / "tmdb.json.gz"

WORKERS = 10
TIMEOUT = 20
MAX_ATTEMPTS = 4

API_KEY = os.environ.get("TMDB_API_KEY", "")
if not API_KEY:
    sys.exit("error: set TMDB_API_KEY environment variable")


def read_links():
    pairs = []
    with open(DATA / "links.csv", newline="") as f:
        for row in csv.DictReader(f):
            tmdb = row.get("tmdbId", "")
            if tmdb:
                try:
                    pairs.append((int(row["movieId"]), int(float(tmdb))))
                except ValueError:
                    continue
    return pairs


def pick_trailer(d: dict) -> str:
    vids = [v for v in d.get("videos", {}).get("results", []) if v.get("site") == "YouTube"]
    trailers = [v for v in vids if v.get("type") == "Trailer"]
    teasers = [v for v in vids if v.get("type") == "Teaser"]
    pick = (
        next((v for v in trailers if v.get("official")), None)
        or (trailers[0] if trailers else None)
        or (teasers[0] if teasers else None)
    )
    return (pick or {}).get("key", "")


def slim_payload(d: dict) -> dict:
    cast = [
        {"name": c.get("name"), "char": c.get("character"), "photo": c.get("profile_path")}
        for c in (d.get("credits", {}).get("cast") or [])[:6]
    ]
    director = next(
        (c.get("name") for c in d.get("credits", {}).get("crew", []) if c.get("job") == "Director"),
        None,
    )
    return {
        "poster": d.get("poster_path"),
        "backdrop": d.get("backdrop_path"),
        "overview": d.get("overview") or "",
        "tagline": d.get("tagline") or "",
        "runtime": d.get("runtime"),
        "release": d.get("release_date"),
        "vote": d.get("vote_average"),
        "votes": d.get("vote_count"),
        "trailer": pick_trailer(d),
        "cast": cast,
        "director": director,
    }


def fetch_one(tmdb_id: int):
    path = CACHE / f"{tmdb_id}.json"
    if path.exists():
        return tmdb_id, "cached"
    url = (
        f"https://api.themoviedb.org/3/movie/{tmdb_id}"
        f"?api_key={API_KEY}&language=en-US&append_to_response=videos,credits"
    )
    for attempt in range(MAX_ATTEMPTS):
        try:
            with urllib.request.urlopen(url, timeout=TIMEOUT) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            path.write_text(json.dumps(slim_payload(data), separators=(",", ":")))
            return tmdb_id, "ok"
        except urllib.error.HTTPError as e:
            if e.code == 404:
                path.write_text('{"nf":1}')  # marker so we never re-fetch
                return tmdb_id, "404"
            if e.code == 429:
                wait = float(e.headers.get("Retry-After") or 2)
                time.sleep(wait + random.random())
                continue
            time.sleep(1.5 * (attempt + 1))
        except Exception:
            time.sleep(1.5 * (attempt + 1))
    return tmdb_id, "failed"


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    pairs = read_links()
    print(f"[tmdb] {len(pairs):,} movies to enrich → {CACHE}")

    counts = {"ok": 0, "cached": 0, "404": 0, "failed": 0}
    t0 = time.time()
    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        futures = [pool.submit(fetch_one, tmdb) for _, tmdb in pairs]
        for n, fut in enumerate(as_completed(futures), 1):
            _, status = fut.result()
            counts[status] = counts.get(status, 0) + 1
            if n % 1000 == 0 or n == len(futures):
                print(f"[tmdb] {n:,}/{len(futures):,} ({time.time() - t0:.0f}s) {counts}")

    # ---- merge into one artifact -------------------------------------------
    merged = {}
    for _, tmdb in pairs:
        path = CACHE / f"{tmdb}.json"
        if not path.exists():
            continue
        try:
            payload = json.loads(path.read_text())
        except json.JSONDecodeError:
            continue
        if payload.get("nf"):
            continue
        merged[str(tmdb)] = payload

    with gzip.open(MERGED, "wt", compresslevel=9) as f:
        json.dump(merged, f, separators=(",", ":"))

    with_poster = sum(1 for v in merged.values() if v.get("poster"))
    print(f"[tmdb] merged {len(merged):,}/{len(pairs):,} → {MERGED.name} "
          f"({MERGED.stat().st_size / 1024 / 1024:.1f} MB)")
    print(f"[tmdb] poster coverage: {with_poster:,} ({100 * with_poster / max(len(merged), 1):.1f}%)")
    print(f"[tmdb] done in {time.time() - t0:.0f}s — counts: {counts}")


if __name__ == "__main__":
    main()
