"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useScroll, useTransform } from "framer-motion";
import { tmdbImage } from "@/lib/tmdb";
import { TrailerModal } from "@/components/TrailerModal";
import type { MovieCard } from "@/lib/types";

const ROTATE_MS = 7000;

export function Hero({ movies }: { movies: MovieCard[] }) {
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [trailer, setTrailer] = useState<string | null>(null);
  const sectionRef = useRef<HTMLElement>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end start"],
  });
  const backdropY = useTransform(scrollYProgress, [0, 1], ["0%", "22%"]);
  const backdropOpacity = useTransform(scrollYProgress, [0, 1], [1, 0.25]);
  const contentY = useTransform(scrollYProgress, [0, 1], ["0%", "38%"]);

  useEffect(() => {
    if (paused || movies.length < 2) return;
    const t = setInterval(
      () => setIdx((i) => (i + 1) % movies.length),
      ROTATE_MS,
    );
    return () => clearInterval(t);
  }, [paused, movies.length]);

  const active = movies[idx];
  if (!active) return null;

  return (
    <section
      ref={sectionRef}
      className="relative h-[92svh] min-h-[560px] overflow-hidden"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-label="Featured films"
    >
      {/* backdrop stack */}
      <motion.div
        className="absolute inset-0"
        style={{ y: backdropY, opacity: backdropOpacity }}
      >
        <AnimatePresence mode="popLayout">
          <motion.div
            key={active.id}
            className="absolute inset-0"
            initial={{ opacity: 0, scale: 1.08 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              opacity: { duration: 1.4, ease: "easeInOut" },
              scale: { duration: 8, ease: "linear" },
            }}
          >
            {active.backdrop && (
              <Image
                src={tmdbImage(active.backdrop, "original")!}
                alt=""
                fill
                priority
                sizes="100vw"
                className="object-cover object-top"
              />
            )}
          </motion.div>
        </AnimatePresence>
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/35 to-ink/10" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink/85 via-ink/20 to-transparent" />
      </motion.div>

      {/* content */}
      <motion.div
        className="relative z-10 mx-auto flex h-full max-w-7xl flex-col justify-end px-6 pb-24 md:px-10 md:pb-28"
        style={{ y: contentY }}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={active.id}
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-2xl"
          >
            <p className="mb-3 flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.3em] text-amber">
              Marquee presents
              <span className="h-px w-10 bg-amber/50" />
            </p>
            <h1 className="font-display text-6xl leading-[0.95] tracking-wide text-cream md:text-8xl">
              {active.title}
            </h1>
            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
              {active.year && <span className="text-cream/80">{active.year}</span>}
              {active.runtime != null && <span>{active.runtime} min</span>}
              <span className="font-display text-base tracking-wider text-amber">
                ★ {active.wr.toFixed(1)}
              </span>
              <span className="text-cream/70">
                {active.genres.slice(0, 3).join(" · ")}
              </span>
              <span className="text-muted/80">
                {active.count.toLocaleString()} ratings
              </span>
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href={`/movie/${active.id}`}
                className="rounded-full bg-amber px-6 py-2.5 text-sm font-semibold text-ink transition-all hover:bg-amber-soft hover:shadow-[0_0_36px_rgba(232,163,61,0.4)]"
              >
                Tonight&apos;s feature
              </Link>
              {active.trailer && (
                <button
                  type="button"
                  onClick={() => setTrailer(active.trailer)}
                  className="flex items-center gap-2 rounded-full border border-cream/25 px-5 py-2.5 text-sm text-cream backdrop-blur-sm transition-all hover:border-amber hover:text-amber"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden>
                    <path fill="currentColor" d="M8 5.5v13l11-6.5-11-6.5z" />
                  </svg>
                  Watch trailer
                </button>
              )}
            </div>
          </motion.div>
        </AnimatePresence>

        {/* film selector strip */}
        <div className="mt-10 flex items-center gap-3">
          {movies.map((m, i) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setIdx(i)}
              aria-label={`Show ${m.title}`}
              className={`h-1 rounded-full transition-all duration-500 ${
                i === idx
                  ? "w-10 bg-amber shadow-[0_0_12px_rgba(232,163,61,0.6)]"
                  : "w-4 bg-line hover:bg-muted"
              }`}
            />
          ))}
        </div>
      </motion.div>

      <TrailerModal
        videoKey={trailer}
        title={active.title}
        onClose={() => setTrailer(null)}
      />
    </section>
  );
}
