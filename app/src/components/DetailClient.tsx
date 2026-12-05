"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useScroll, useTransform } from "framer-motion";
import { tmdbImage } from "@/lib/tmdb";
import { useProfile } from "@/lib/profile";
import { RateStars } from "@/components/RateStars";
import { MovieCard } from "@/components/MovieCard";
import { TrailerModal } from "@/components/TrailerModal";
import type { MovieDetail } from "@/lib/types";

interface Props {
  movie: MovieDetail;
  similarCf: MovieDetail[];
  similarContent: MovieDetail[];
}

type Tab = "cf" | "content";

export function DetailClient({ movie, similarCf, similarContent }: Props) {
  const { ratings, watchlist, toggleWatchlist } = useProfile();
  const [trailer, setTrailer] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("cf");
  const heroRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const backdropY = useTransform(scrollYProgress, [0, 1], ["0%", "18%"]);
  const fade = useTransform(scrollYProgress, [0, 0.8], [1, 0]);

  const saved = watchlist.includes(String(movie.id));
  const userRating = ratings[String(movie.id)];

  return (
    <div className="pb-8">
      {/* ---------------- backdrop hero ---------------- */}
      <div ref={heroRef} className="relative h-[78svh] min-h-[560px]">
        <motion.div className="absolute inset-0" style={{ y: backdropY }}>
          {movie.backdrop ? (
            <Image
              src={tmdbImage(movie.backdrop, "original")!}
              alt=""
              fill
              priority
              sizes="100vw"
              className="object-cover object-top"
            />
          ) : movie.poster ? (
            <Image
              src={tmdbImage(movie.poster, "w780")!}
              alt=""
              fill
              priority
              sizes="100vw"
              className="object-cover object-top opacity-40 blur-sm"
            />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/45 to-ink/20" />
          <div className="absolute inset-0 bg-gradient-to-r from-ink/80 via-transparent to-ink/40" />
        </motion.div>

        <motion.div
          style={{ opacity: fade }}
          className="relative z-10 mx-auto flex h-full max-w-7xl items-end px-6 pb-16 md:px-10"
        >
          <div className="flex w-full flex-col gap-8 md:flex-row md:items-end">
            {/* poster */}
            <motion.div
              className="relative hidden w-[230px] shrink-0 overflow-hidden rounded-2xl border border-line shadow-[0_30px_80px_rgba(0,0,0,0.8)] md:block"
              initial={{ opacity: 0, y: 32, rotate: -2 }}
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="aspect-[2/3]">
                {movie.poster ? (
                  <Image
                    src={tmdbImage(movie.poster, "w780")!}
                    alt={movie.title}
                    fill
                    priority
                    sizes="230px"
                    className="object-cover"
                  />
                ) : (
                  <span className="flex h-full items-center justify-center font-display text-6xl text-line">
                    {movie.title[0]}
                  </span>
                )}
              </div>
            </motion.div>

            {/* head info */}
            <motion.div
              className="min-w-0 flex-1"
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            >
              <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.3em] text-amber">
                {movie.genres.slice(0, 3).join(" · ") || "Film"}
              </p>
              <h1 className="font-display text-5xl leading-[0.95] tracking-wide text-cream md:text-7xl">
                {movie.title}
                {movie.year && (
                  <span className="ml-3 align-top font-sans text-xl font-light text-muted">
                    {movie.year}
                  </span>
                )}
              </h1>
              {movie.tagline && (
                <p className="mt-3 font-serif text-lg italic text-cream/70">
                  “{movie.tagline}”
                </p>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted">
                <span className="font-display text-2xl tracking-wider text-amber">
                  ★ {movie.wr.toFixed(1)}
                  <span className="ml-1.5 font-sans text-xs text-muted">
                    ({movie.count.toLocaleString()} ratings)
                  </span>
                </span>
                {movie.runtime != null && <span>{movie.runtime} min</span>}
                {movie.release && (
                  <span>{new Date(movie.release).getFullYear()}</span>
                )}
                {movie.director && (
                  <span className="text-cream/80">dir. {movie.director}</span>
                )}
                {movie.imdbId && (
                  <a
                    href={`https://www.imdb.com/title/${movie.imdbId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="underline decoration-line underline-offset-4 hover:text-cream"
                  >
                    IMDb
                  </a>
                )}
              </div>

              {/* actions */}
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2.5 rounded-full border border-line bg-surface/70 px-4 py-2 backdrop-blur-sm">
                  <span className="text-xs text-muted">
                    {userRating ? "Your rating" : "Rate it"}
                  </span>
                  <RateStars movieId={movie.id} size={18} showClear={false} />
                </div>

                <button
                  type="button"
                  onClick={() => toggleWatchlist(movie.id)}
                  className={`flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition-all ${
                    saved
                      ? "bg-amber text-ink hover:bg-amber-soft"
                      : "border border-cream/25 text-cream hover:border-amber hover:text-amber"
                  }`}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden>
                    <path
                      fill="currentColor"
                      d="M6 3h12a1 1 0 0 1 1 1v16.2a.6.6 0 0 1-.92.5L12 17.3l-6.08 3.4A.6.6 0 0 1 5 20.2V4a1 1 0 0 1 1-1z"
                    />
                  </svg>
                  {saved ? "On your list" : "Watchlist"}
                </button>

                {movie.trailer && (
                  <button
                    type="button"
                    onClick={() => setTrailer(movie.trailer)}
                    className="flex items-center gap-2 rounded-full border border-cream/25 px-5 py-2.5 text-sm text-cream transition-all hover:border-amber hover:text-amber"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden>
                      <path fill="currentColor" d="M8 5.5v13l11-6.5-11-6.5z" />
                    </svg>
                    Trailer
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        </motion.div>
      </div>

      {/* ---------------- body ---------------- */}
      <div className="mx-auto max-w-7xl px-6 md:px-10">
        <div className="grid gap-12 py-10 lg:grid-cols-[1.6fr_1fr]">
          <div>
            <h2 className="mb-3 font-display text-2xl tracking-wider text-cream">
              The story
            </h2>
            <p className="max-w-2xl leading-relaxed text-cream/80">
              {movie.overview || "No synopsis available for this film."}
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-surface/60 p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-amber/80">
              Community verdict
            </p>
            <div className="mt-3 flex items-end gap-4">
              <span className="font-display text-6xl leading-none text-cream">
                {movie.mean?.toFixed(1) ?? "—"}
              </span>
              <span className="pb-1 text-xs text-muted">
                avg rating
                <br />
                {movie.votes != null && (
                  <>
                    TMDB {movie.vote?.toFixed(1) ?? "—"} ·{" "}
                    {movie.votes.toLocaleString()} votes
                  </>
                )}
              </span>
            </div>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-line">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-amber/60 to-amber"
                initial={{ width: 0 }}
                whileInView={{ width: `${((movie.mean ?? 0) / 5) * 100}%` }}
                viewport={{ once: true }}
                transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
          </div>
        </div>

        {/* cast */}
        {movie.cast.length > 0 && (
          <section className="py-6">
            <h2 className="mb-4 font-display text-2xl tracking-wider text-cream">
              The players
            </h2>
            <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2">
              {movie.cast.map((c) => (
                <div key={c.name} className="w-[96px] shrink-0 text-center">
                  <div className="relative mx-auto aspect-square w-20 overflow-hidden rounded-full border border-line bg-surface">
                    {c.photo ? (
                      <Image
                        src={tmdbImage(c.photo, "w185")!}
                        alt={c.name}
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    ) : (
                      <span className="flex h-full items-center justify-center font-display text-xl text-muted">
                        {c.name[0]}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 truncate text-xs font-medium text-cream/90">
                    {c.name}
                  </p>
                  <p className="truncate text-[11px] text-muted">{c.char}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* similar — dual tabs showcasing both models */}
        <section className="py-10">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-display text-3xl tracking-wide text-cream">
              More like this
            </h2>
            <div className="flex rounded-full border border-line p-1">
              {(
                [
                  ["cf", "Audience also loved"],
                  ["content", "Similar vibe"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`rounded-full px-4 py-1.5 text-xs transition-all ${
                    tab === key
                      ? "bg-amber text-ink"
                      : "text-muted hover:text-cream"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <p className="mb-5 text-xs text-muted">
            {tab === "cf"
              ? "Collaborative filtering — viewers whose ratings mirror yours loved these."
              : "Content model — matched on genre and community tag fingerprints."}
          </p>
          <div className="grid grid-cols-2 justify-items-center gap-x-3 gap-y-6 sm:grid-cols-4 lg:grid-cols-6">
            {(tab === "cf" ? similarCf : similarContent).map((m) => (
              <MovieCard key={m.id} movie={m} />
            ))}
          </div>
        </section>

        <div className="py-6">
          <Link
            href="/"
            className="font-mono text-xs uppercase tracking-[0.25em] text-muted transition-colors hover:text-amber"
          >
            ← Back to the marquee
          </Link>
        </div>
      </div>

      <TrailerModal
        videoKey={trailer}
        title={movie.title}
        onClose={() => setTrailer(null)}
      />
    </div>
  );
}
