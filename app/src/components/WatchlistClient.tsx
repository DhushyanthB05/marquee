"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useProfile } from "@/lib/profile";
import { MovieCard } from "@/components/MovieCard";
import type { MovieCard as MovieCardType } from "@/lib/types";

function useMoviesByIds(ids: string[], ready: boolean) {
  const [movies, setMovies] = useState<MovieCardType[] | null>(null);
  const key = ids.join(",");

  useEffect(() => {
    if (!ready) return;
    if (key === "") {
      setMovies([]);
      return;
    }
    (async () => {
      try {
        const res = await fetch(`/api/movies?ids=${key}`);
        const data = (await res.json()) as { results: MovieCardType[] };
        setMovies(data.results);
      } catch {
        setMovies([]);
      }
    })();
  }, [key, ready]);

  return movies;
}

export function WatchlistClient() {
  const { ratings, watchlist, ready, setQuizOpen, clearProfile } = useProfile();
  const saved = useMoviesByIds(watchlist, ready);
  const rated = useMoviesByIds(Object.keys(ratings), ready);

  const empty = ready && saved?.length === 0 && rated?.length === 0;

  return (
    <div className="mx-auto max-w-7xl px-6 pb-16 pt-28 md:px-10">
      <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-amber/80">
        Saved in your browser · no account needed
      </p>
      <h1 className="mt-1 font-display text-5xl tracking-wide text-cream md:text-6xl">
        Your list
      </h1>
      <div className="bulb-row mt-4 max-w-md opacity-70" />

      {empty && (
        <motion.div
          className="mt-14 flex flex-col items-start gap-4 rounded-2xl border border-dashed border-line bg-surface/50 px-8 py-12"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <p className="font-serif text-2xl italic text-cream/90">
            Nothing here yet — the reel is empty.
          </p>
          <p className="max-w-lg text-sm leading-relaxed text-muted">
            Tap the bookmark on any poster to save it, or rate a few films to
            build your taste profile.
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setQuizOpen(true)}
              className="rounded-full bg-amber px-6 py-2.5 text-sm font-semibold text-ink transition-all hover:bg-amber-soft"
            >
              Pick your favorites
            </button>
            <a
              href="/"
              className="rounded-full border border-line px-6 py-2.5 text-sm text-cream transition-colors hover:border-amber hover:text-amber"
            >
              Browse films
            </a>
          </div>
        </motion.div>
      )}

      {saved && saved.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-5 font-display text-3xl tracking-wide text-cream">
            Watchlist{" "}
            <span className="ml-1 align-middle font-sans text-sm text-muted">
              {saved.length}
            </span>
          </h2>
          <div className="grid grid-cols-2 justify-items-center gap-x-3 gap-y-6 sm:grid-cols-4 lg:grid-cols-6">
            {saved.map((m) => (
              <MovieCard key={m.id} movie={m} />
            ))}
          </div>
        </section>
      )}

      {rated && rated.length > 0 && (
        <section className="mt-14">
          <div className="mb-5 flex items-end justify-between">
            <h2 className="font-display text-3xl tracking-wide text-cream">
              Your ratings{" "}
              <span className="ml-1 align-middle font-sans text-sm text-muted">
                {rated.length}
              </span>
            </h2>
            <button
              type="button"
              onClick={clearProfile}
              className="text-xs text-muted transition-colors hover:text-amber"
            >
              Clear taste profile
            </button>
          </div>
          <div className="grid grid-cols-2 justify-items-center gap-x-3 gap-y-6 sm:grid-cols-4 lg:grid-cols-6">
            {rated.map((m) => (
              <MovieCard key={m.id} movie={m} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
