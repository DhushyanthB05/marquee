"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useProfile } from "@/lib/profile";
import { MOOD_GENRES } from "@/lib/moods";
import { MovieCard } from "@/components/MovieCard";
import type { MovieCard as MovieCardType } from "@/lib/types";

type Ranked = MovieCardType & { reason: string | null };

export function ForYou() {
  const { ratings, hasTaste, setQuizOpen, ready } = useProfile();
  const [mood, setMood] = useState<string | null>(null);
  const [recs, setRecs] = useState<Ranked[] | null>(null);
  const [loading, setLoading] = useState(false);
  const ratingsKey = useMemo(() => JSON.stringify(ratings), [ratings]);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (!hasTaste && !mood) {
      setRecs(null);
      return;
    }
    setLoading(true);
    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;
      try {
        const res = await fetch("/api/recs", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            ratings: JSON.parse(ratingsKey) as Record<string, number>,
            mood: mood ?? undefined,
            limit: 24,
          }),
          signal: ac.signal,
        });
        if (!res.ok) throw new Error("recs failed");
        const data = (await res.json()) as { results: Ranked[] };
        setRecs(data.results);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setRecs(null);
      } finally {
        setLoading(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [ready, hasTaste, ratingsKey, mood]);

  return (
    <section id="for-you" className="scroll-mt-24 py-6">
      <div className="mx-auto max-w-7xl px-6 md:px-10">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-1 font-mono text-[11px] uppercase tracking-[0.25em] text-amber/80">
              Live hybrid ranking · CF × SVD × content
            </p>
            <h2 className="font-display text-3xl tracking-wide text-cream md:text-4xl">
              {mood ? `For you — ${mood}` : "For you"}
            </h2>
          </div>

          <div className="no-scrollbar flex max-w-full gap-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => setMood(null)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs transition-all ${
                mood === null
                  ? "border-amber bg-amber/10 text-amber"
                  : "border-line text-muted hover:border-amber/40 hover:text-cream"
              }`}
            >
              Your taste
            </button>
            {Object.keys(MOOD_GENRES).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMood(mood === m ? null : m)}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs transition-all ${
                  mood === m
                    ? "border-amber bg-amber/10 text-amber"
                    : "border-line text-muted hover:border-amber/40 hover:text-cream"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {!hasTaste && !mood ? (
          <motion.div
            className="flex flex-col items-start gap-4 rounded-2xl border border-dashed border-line bg-surface/50 px-8 py-12"
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <p className="font-serif text-2xl italic text-cream/90">
              Your marquee is waiting to be lit.
            </p>
            <p className="max-w-lg text-sm leading-relaxed text-muted">
              Rate a few films — or pick five favorites — and the engine will
              start ranking tonight&apos;s feature for you. Everything updates
              live, in your browser.
            </p>
            <button
              type="button"
              onClick={() => setQuizOpen(true)}
              className="rounded-full bg-amber px-6 py-2.5 text-sm font-semibold text-ink transition-all hover:bg-amber-soft hover:shadow-[0_0_36px_rgba(232,163,61,0.4)]"
            >
              Pick your favorites
            </button>
          </motion.div>
        ) : (
          <div className="relative">
            <div className="no-scrollbar flex snap-x gap-3.5 overflow-x-auto pb-3">
              {loading && recs === null
                ? Array.from({ length: 10 }).map((_, i) => (
                    <div
                      key={i}
                      className="w-[168px] shrink-0 snap-start sm:w-[188px]"
                    >
                      <div className="aspect-[2/3] animate-pulse rounded-xl bg-surface" />
                      <div className="mt-2 h-3 w-3/4 animate-pulse rounded bg-surface" />
                    </div>
                  ))
                : recs?.map((m, i) => (
                    <div key={m.id} className="snap-start">
                      <MovieCard movie={m} reason={m.reason} />
                    </div>
                  ))}
              {recs?.length === 0 && (
                <p className="py-8 text-sm text-muted">
                  Nothing here yet — try another mood or rate more films.
                </p>
              )}
            </div>
            <div className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-ink to-transparent" />
            <div className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-ink to-transparent" />
          </div>
        )}
      </div>
    </section>
  );
}
