"use client";

import { useCallback, useRef } from "react";
import { motion } from "framer-motion";
import { MovieCard } from "@/components/MovieCard";
import type { MovieCard as MovieCardType } from "@/lib/types";

interface Props {
  title: string;
  kicker?: string;
  anchor?: string;
  movies: MovieCardType[];
  numbered?: boolean;
  priority?: boolean;
}

/** Horizontal, snap-scrolling shelf of posters with arrow controls. */
export function Shelf({
  title,
  kicker,
  anchor,
  movies,
  numbered = false,
  priority = false,
}: Props) {
  const trackRef = useRef<HTMLDivElement>(null);

  const scroll = useCallback((dir: 1 | -1) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: "smooth" });
  }, []);

  if (movies.length === 0) return null;

  return (
    <section id={anchor} className="scroll-mt-24 py-6">
      <motion.div
        className="mx-auto max-w-7xl px-6 md:px-10"
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-60px" }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            {kicker && (
              <p className="mb-1 font-mono text-[11px] uppercase tracking-[0.25em] text-amber/80">
                {kicker}
              </p>
            )}
            <h2 className="font-display text-3xl tracking-wide text-cream md:text-4xl">
              {title}
            </h2>
          </div>
          <div className="flex gap-2">
            {([-1, 1] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => scroll(dir)}
                aria-label={dir === -1 ? "Scroll left" : "Scroll right"}
                className="grid size-9 place-items-center rounded-full border border-line text-muted transition-all hover:border-amber/60 hover:text-amber"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden
                  style={{ transform: dir === -1 ? "rotate(180deg)" : undefined }}
                >
                  <path
                    d="M9 5l7 7-7 7"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            ))}
          </div>
        </div>
      </motion.div>

      <div className="relative">
        <div
          ref={trackRef}
          className="no-scrollbar mx-auto flex max-w-7xl snap-x gap-3.5 overflow-x-auto px-6 pb-3 md:px-10"
        >
          {movies.map((m, i) => (
            <div key={m.id} className="snap-start">
              <MovieCard
                movie={m}
                rank={numbered ? i + 1 : undefined}
                priority={priority && i < 4}
              />
            </div>
          ))}
        </div>
        {/* edge fades */}
        <div className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-ink to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-ink to-transparent" />
      </div>
    </section>
  );
}
