"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { tmdbImage } from "@/lib/tmdb";
import type { MovieCard } from "@/lib/types";

interface Props {
  open: boolean;
  onClose: () => void;
}

export function SearchPalette({ open, onClose }: Props) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MovieCard[]>([]);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery("");
      setResults([]);
      setActive(0);
    }
  }, [open]);

  useEffect(() => {
    const needle = query.trim();
    if (needle.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(needle)}`, {
          signal: ac.signal,
        });
        const data = (await res.json()) as { results: MovieCard[] };
        setResults(data.results);
        setActive(0);
      } catch {
        /* aborted */
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [query]);

  const go = useCallback(
    (id: number) => {
      onClose();
      router.push(`/movie/${id}`);
    },
    [onClose, router],
  );

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") onClose();
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    }
    if (e.key === "Enter" && results[active]) {
      go(results[active].id);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] flex items-start justify-center bg-ink/70 px-4 pt-[12vh] backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Search movies"
        >
          <motion.div
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface-2 shadow-[0_40px_120px_rgba(0,0,0,0.7)]"
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-line px-5">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                className="shrink-0 text-amber"
                aria-hidden
              >
                <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
                <path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="2" />
              </svg>
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Search 9,700+ films…"
                className="w-full bg-transparent py-4 text-[15px] text-cream outline-none placeholder:text-muted/70"
              />
              {loading && (
                <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-line border-t-amber" />
              )}
              <kbd className="shrink-0 rounded border border-line bg-ink px-1.5 py-0.5 font-mono text-[10px] text-muted">
                ESC
              </kbd>
            </div>

            <div className="max-h-[46vh] overflow-y-auto p-2">
              {query.trim().length >= 2 && results.length === 0 && !loading && (
                <p className="px-4 py-8 text-center text-sm text-muted">
                  No films match “{query.trim()}”.
                </p>
              )}
              {results.map((m, i) => (
                <button
                  key={m.id}
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(m.id)}
                  className={`flex w-full items-center gap-4 rounded-xl px-3 py-2.5 text-left transition-colors ${
                    i === active ? "bg-amber/10" : ""
                  }`}
                >
                  <span className="relative block h-16 w-11 shrink-0 overflow-hidden rounded-md bg-surface">
                    {m.poster ? (
                      <Image
                        src={tmdbImage(m.poster, "w154")!}
                        alt=""
                        fill
                        sizes="44px"
                        className="object-cover"
                      />
                    ) : (
                      <span className="flex h-full items-center justify-center font-display text-lg text-muted">
                        {m.title[0]}
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] text-cream">
                      {m.title}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted">
                      {m.year ?? "—"} · {m.genres.slice(0, 3).join(" / ")}
                    </span>
                  </span>
                  {m.mean != null && (
                    <span className="shrink-0 font-display text-lg text-amber">
                      ★{m.mean.toFixed(1)}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
