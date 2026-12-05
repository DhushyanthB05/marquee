"use client";

import { useState } from "react";
import { useProfile } from "@/lib/profile";

interface Props {
  movieId: number;
  size?: number;
  showClear?: boolean;
}

/** Five-star rating control bound to the local taste profile. */
export function RateStars({ movieId, size = 16, showClear = true }: Props) {
  const { ratings, rate, unrate } = useProfile();
  const [hover, setHover] = useState<number | null>(null);
  const current = ratings[String(movieId)] ?? 0;
  const shown = hover ?? current;

  return (
    <div
      className="flex items-center gap-0.5"
      role="radiogroup"
      aria-label={`Rate ${movieId}`}
      onMouseLeave={() => setHover(null)}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={current === star}
          aria-label={`${star} star${star > 1 ? "s" : ""}`}
          onMouseEnter={() => setHover(star)}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            current === star ? unrate(movieId) : rate(movieId, star);
          }}
          className="p-0.5 transition-transform hover:scale-125"
        >
          <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            aria-hidden
            className={star <= shown ? "text-amber" : "text-line"}
            style={
              star <= shown
                ? { filter: "drop-shadow(0 0 6px rgba(232,163,61,0.5))" }
                : undefined
            }
          >
            <path
              fill="currentColor"
              d="M12 2.5l2.95 6.02 6.65.94-4.82 4.66 1.16 6.63L12 17.6l-5.94 3.15 1.16-6.63L2.4 9.46l6.65-.94L12 2.5z"
            />
          </svg>
        </button>
      ))}
      {showClear && current > 0 && (
        <button
          type="button"
          aria-label="Clear rating"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            unrate(movieId);
          }}
          className="ml-1 grid size-4 place-items-center rounded-full border border-line text-[10px] text-muted transition-colors hover:border-amber hover:text-amber"
        >
          ×
        </button>
      )}
    </div>
  );
}
