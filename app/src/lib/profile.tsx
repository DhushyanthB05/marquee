"use client";

/**
 * Taste profile — localStorage-backed ratings + watchlist, shared app-wide.
 * No login, no database: the profile lives in the visitor's browser.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

const KEY = "marquee.profile.v1";

interface StoredProfile {
  ratings: Record<string, number>;
  watchlist: string[];
}

interface ProfileContextValue {
  /** Ratings keyed by MovieLens movieId (string keys, as stored in JSON). */
  ratings: Record<string, number>;
  watchlist: string[];
  /** True after hydration (safe to render profile-dependent UI). */
  ready: boolean;
  /** Enough signal for the live recommender. */
  hasTaste: boolean;
  quizOpen: boolean;
  setQuizOpen: (open: boolean) => void;
  rate: (id: number, stars: number) => void;
  unrate: (id: number) => void;
  toggleWatchlist: (id: number) => void;
  clearProfile: () => void;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

const EMPTY: StoredProfile = { ratings: {}, watchlist: [] };

function readStored(): StoredProfile {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<StoredProfile>;
    return {
      ratings: parsed.ratings ?? {},
      watchlist: parsed.watchlist ?? [],
    };
  } catch {
    return EMPTY;
  }
}

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [stored, setStored] = useState<StoredProfile>(EMPTY);
  const [ready, setReady] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);

  useEffect(() => {
    setStored(readStored());
    setReady(true);
  }, []);

  const persist = useCallback((next: StoredProfile) => {
    setStored(next);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* private mode etc. — profile stays in memory */
    }
  }, []);

  const rate = useCallback(
    (id: number, stars: number) => {
      const current = readStored();
      persist({
        ...current,
        ratings: { ...current.ratings, [String(id)]: stars },
      });
    },
    [persist],
  );

  const unrate = useCallback(
    (id: number) => {
      const current = readStored();
      const ratings = { ...current.ratings };
      delete ratings[String(id)];
      persist({ ...current, ratings });
    },
    [persist],
  );

  const toggleWatchlist = useCallback(
    (id: number) => {
      const current = readStored();
      const key = String(id);
      const watchlist = current.watchlist.includes(key)
        ? current.watchlist.filter((x) => x !== key)
        : [...current.watchlist, key];
      persist({ ...current, watchlist });
    },
    [persist],
  );

  const clearProfile = useCallback(() => {
    persist(EMPTY);
  }, [persist]);

  const value = useMemo<ProfileContextValue>(() => {
    const count = Object.keys(stored.ratings).length;
    return {
      ratings: stored.ratings,
      watchlist: stored.watchlist,
      ready,
      hasTaste: count >= 3,
      quizOpen,
      setQuizOpen,
      rate,
      unrate,
      toggleWatchlist,
      clearProfile,
    };
  }, [stored, ready, quizOpen, rate, unrate, toggleWatchlist, clearProfile]);

  return (
    <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>
  );
}

export function useProfile(): ProfileContextValue {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error("useProfile must be used inside ProfileProvider");
  return ctx;
}
