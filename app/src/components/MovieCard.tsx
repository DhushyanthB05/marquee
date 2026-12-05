"use client";

import Image from "next/image";
import Link from "next/link";
import { tmdbImage } from "@/lib/tmdb";
import { useProfile } from "@/lib/profile";
import { RateStars } from "@/components/RateStars";
import type { MovieCard as MovieCardType } from "@/lib/types";

interface Props {
  movie: MovieCardType;
  rank?: number;
  reason?: string | null;
  priority?: boolean;
}

export function MovieCard({ movie, rank, reason, priority = false }: Props) {
  const { ratings, watchlist, toggleWatchlist } = useProfile();
  const userRating = ratings[String(movie.id)];
  const saved = watchlist.includes(String(movie.id));

  return (
    <div className="group relative w-[168px] shrink-0 select-none sm:w-[188px]">
      <Link
        href={`/movie/${movie.id}`}
        className="block outline-none"
        aria-label={`${movie.title}${movie.year ? ` (${movie.year})` : ""}`}
      >
        <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line/80 bg-surface transition-all duration-300 ease-out group-hover:-translate-y-1.5 group-hover:border-amber/40 group-hover:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.8),0_0_30px_-6px_rgba(232,163,61,0.25)]">
          {movie.poster ? (
            <Image
              src={tmdbImage(movie.poster, "w500")!}
              alt=""
              fill
              sizes="188px"
              priority={priority}
              className="object-cover transition-transform duration-500 group-hover:scale-[1.06]"
            />
          ) : (
            <span className="flex h-full items-center justify-center bg-gradient-to-b from-surface-2 to-surface font-display text-4xl text-line">
              {movie.title[0]}
            </span>
          )}

          {rank != null && (
            <span className="absolute left-2 top-1 font-display text-3xl leading-none text-cream/90 [text-shadow:0_2px_12px_rgba(0,0,0,0.9)]">
              {rank}
            </span>
          )}

          {userRating != null && (
            <span className="absolute right-1.5 top-1.5 rounded-full bg-ink/85 px-1.5 py-0.5 font-display text-sm text-amber backdrop-blur-sm">
              ★{userRating}
            </span>
          )}

          {/* hover overlay */}
          <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-ink via-ink/60 to-transparent p-3 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
            <div onClick={(e) => e.preventDefault()}>
              <RateStars movieId={movie.id} size={13} />
            </div>
          </div>
        </div>

        <div className="mt-2 px-0.5">
          <p className="truncate text-[13px] font-medium text-cream/95">
            {movie.title}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-muted">
            {movie.year ?? "—"}
            {movie.mean != null && (
              <span className="text-amber/80"> · ★{movie.mean.toFixed(1)}</span>
            )}
            {reason && <span className="text-amber-soft/90"> · {reason}</span>}
          </p>
        </div>
      </Link>

      <button
        type="button"
        aria-label={saved ? "Remove from watchlist" : "Add to watchlist"}
        onClick={() => toggleWatchlist(movie.id)}
        className={`absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-full backdrop-blur-sm transition-all ${
          saved
            ? "bg-amber text-ink opacity-100"
            : "bg-ink/70 text-cream opacity-0 hover:bg-ink group-hover:opacity-100"
        }`}
      >
        <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden>
          <path
            fill="currentColor"
            d="M6 3h12a1 1 0 0 1 1 1v16.2a.6.6 0 0 1-.92.5L12 17.3l-6.08 3.4A.6.6 0 0 1 5 20.2V4a1 1 0 0 1 1-1z"
          />
        </svg>
      </button>
    </div>
  );
}
