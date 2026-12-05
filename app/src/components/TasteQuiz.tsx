"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { useProfile } from "@/lib/profile";
import { tmdbImage } from "@/lib/tmdb";
import type { MovieCard } from "@/lib/types";

const MIN_PICKS = 5;
const POOL_SIZE = 36;

/** Onboarding taste picker — solves the cold-start with 5 favorite films. */
export function TasteQuiz() {
  const { quizOpen, setQuizOpen, rate } = useProfile();
  const [pool, setPool] = useState<MovieCard[] | null>(null);
  const [picks, setPicks] = useState<Map<number, number>>(new Map());
  const [step, setStep] = useState<1 | 2>(1);

  useEffect(() => {
    if (!quizOpen || pool) return;
    (async () => {
      try {
        const res = await fetch("/api/catalog");
        const data = (await res.json()) as {
          trending: MovieCard[];
          top_rated: MovieCard[];
        };
        const seen = new Set<number>();
        const merged: MovieCard[] = [];
        for (const m of [...data.trending, ...data.top_rated]) {
          if (seen.has(m.id)) continue;
          seen.add(m.id);
          merged.push(m);
        }
        setPool(merged.slice(0, POOL_SIZE));
      } catch {
        setPool([]);
      }
    })();
  }, [quizOpen, pool]);

  useEffect(() => {
    if (quizOpen) {
      setPicks(new Map());
      setStep(1);
    }
  }, [quizOpen]);

  const togglePick = (m: MovieCard) => {
    setPicks((prev) => {
      const next = new Map(prev);
      if (next.has(m.id)) next.delete(m.id);
      else next.set(m.id, 4);
      return next;
    });
  };

  const save = () => {
    for (const [id, stars] of picks) rate(id, stars);
    setQuizOpen(false);
  };

  const picked = [...picks.keys()];
  const poolMap = new Map((pool ?? []).map((m) => [m.id, m]));

  return (
    <AnimatePresence>
      {quizOpen && (
        <motion.div
          className="fixed inset-0 z-[75] overflow-y-auto bg-ink/85 px-4 py-10 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setQuizOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Pick your favorite films"
        >
          <motion.div
            className="mx-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_40px_120px_rgba(0,0,0,0.8)]"
            initial={{ y: 28, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 20, scale: 0.98 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-6 py-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-amber/80">
                  {step === 1 ? "Step 1 of 2 · cold-start solver" : "Step 2 of 2"}
                </p>
                <h2 className="mt-1 font-display text-2xl tracking-wide text-cream">
                  {step === 1
                    ? "Pick at least five favorites"
                    : "How much did you love them?"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setQuizOpen(false)}
                aria-label="Close"
                className="grid size-8 place-items-center rounded-full border border-line text-muted transition-colors hover:border-amber hover:text-amber"
              >
                ×
              </button>
            </div>

            {step === 1 && (
              <div className="p-6">
                {!pool ? (
                  <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                    {Array.from({ length: 12 }).map((_, i) => (
                      <div
                        key={i}
                        className="aspect-[2/3] animate-pulse rounded-lg bg-surface-2"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                    {pool.map((m) => {
                      const active = picks.has(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => togglePick(m)}
                          aria-pressed={active}
                          className={`group relative aspect-[2/3] overflow-hidden rounded-lg border transition-all duration-200 ${
                            active
                              ? "scale-[1.03] border-amber shadow-[0_0_24px_rgba(232,163,61,0.35)]"
                              : "border-line hover:border-muted"
                          }`}
                        >
                          {m.poster ? (
                            <Image
                              src={tmdbImage(m.poster, "w342")!}
                              alt={m.title}
                              fill
                              sizes="(max-width:640px) 30vw, 110px"
                              className="object-cover"
                            />
                          ) : (
                            <span className="flex h-full items-center justify-center font-display text-2xl text-muted">
                              {m.title[0]}
                            </span>
                          )}
                          {active && (
                            <span className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-amber font-mono text-[10px] font-bold text-ink">
                              ✓
                            </span>
                          )}
                          <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/95 to-transparent px-1.5 pb-1 pt-4 text-[10px] leading-tight text-cream/90 opacity-0 transition-opacity group-hover:opacity-100">
                            {m.title}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="mt-6 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setQuizOpen(false)}
                    className="text-sm text-muted transition-colors hover:text-cream"
                  >
                    Skip for now
                  </button>
                  <button
                    type="button"
                    disabled={picks.size < MIN_PICKS}
                    onClick={() => setStep(2)}
                    className="rounded-full bg-amber px-6 py-2.5 text-sm font-semibold text-ink transition-all enabled:hover:bg-amber-soft enabled:hover:shadow-[0_0_36px_rgba(232,163,61,0.4)] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Continue{picks.size >= MIN_PICKS ? "" : ` (${picks.size}/${MIN_PICKS})`}
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="p-6">
                <p className="mb-5 font-serif text-lg italic text-muted">
                  “Five good films tell me more about you than five hundred
                  mediocre ones.”
                </p>
                <div className="flex flex-col gap-3">
                  {picked.map((id) => {
                    const m = poolMap.get(id);
                    if (!m) return null;
                    return (
                      <div
                        key={id}
                        className="flex items-center gap-4 rounded-xl border border-line bg-surface-2/60 px-4 py-3"
                      >
                        <span className="relative block h-14 w-10 shrink-0 overflow-hidden rounded-md">
                          {m.poster && (
                            <Image
                              src={tmdbImage(m.poster, "w154")!}
                              alt=""
                              fill
                              sizes="40px"
                              className="object-cover"
                            />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-cream">
                            {m.title}
                          </span>
                          <span className="text-xs text-muted">
                            {m.year ?? ""} · {m.genres.slice(0, 2).join(" / ")}
                          </span>
                        </span>
                        <div className="flex gap-1">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <button
                              key={s}
                              type="button"
                              aria-label={`${s} stars for ${m.title}`}
                              onClick={() =>
                                setPicks((prev) => new Map(prev).set(id, s))
                              }
                              className="p-0.5 transition-transform hover:scale-125"
                            >
                              <svg
                                width="16"
                                height="16"
                                viewBox="0 0 24 24"
                                aria-hidden
                                className={
                                  s <= (picks.get(id) ?? 4)
                                    ? "text-amber"
                                    : "text-line"
                                }
                              >
                                <path
                                  fill="currentColor"
                                  d="M12 2.5l2.95 6.02 6.65.94-4.82 4.66 1.16 6.63L12 17.6l-5.94 3.15 1.16-6.63L2.4 9.46l6.65-.94L12 2.5z"
                                />
                              </svg>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-6 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-sm text-muted transition-colors hover:text-cream"
                  >
                    ← Back
                  </button>
                  <button
                    type="button"
                    onClick={save}
                    className="rounded-full bg-amber px-6 py-2.5 text-sm font-semibold text-ink transition-all hover:bg-amber-soft hover:shadow-[0_0_36px_rgba(232,163,61,0.4)]"
                  >
                    Light up my marquee
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
