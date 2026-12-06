"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useProfile } from "@/lib/profile";
import { SearchPalette } from "@/components/SearchPalette";

export function Nav() {
  const { hasTaste, setQuizOpen, ready } = useProfile();
  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-all duration-500 ${
          scrolled ? "glass border-b border-line/70 py-3" : "py-5"
        }`}
      >
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-6 md:px-10">
          <Link href="/" className="group flex items-center gap-3">
            <span className="font-display text-[1.65rem] leading-none tracking-[0.3em] text-cream transition-colors group-hover:text-amber-soft">
              MARQUEE
            </span>
            <span className="bulb-row hidden w-16 animate-bulb sm:block" />
          </Link>

          <nav className="ml-auto hidden items-center gap-7 text-sm text-muted md:flex">
            <Link className="transition-colors hover:text-cream" href="/">
              Discover
            </Link>
            <Link className="transition-colors hover:text-cream" href="/watchlist">
              Your list
            </Link>
            <a className="transition-colors hover:text-cream" href="/#genres">
              Genres
            </a>
          </nav>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="ml-auto flex items-center gap-2 rounded-full border border-line bg-surface/60 py-1.5 pl-3 pr-2 text-sm text-muted transition-colors hover:border-amber/50 hover:text-cream md:ml-0"
            aria-label="Search movies"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
              <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
              <path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="2" />
            </svg>
            <span className="hidden sm:inline">Search</span>
            <kbd className="hidden rounded border border-line bg-ink px-1.5 py-0.5 font-mono text-[10px] text-muted sm:inline">
              ⌘K
            </kbd>
          </button>

          {ready && (
            <button
              type="button"
              onClick={() => setQuizOpen(true)}
              className="hidden rounded-full bg-amber px-4 py-1.5 text-sm font-medium text-ink transition-all hover:bg-amber-soft hover:shadow-[0_0_24px_rgba(232,163,61,0.35)] md:block"
            >
              {hasTaste ? "Update taste" : "Get started"}
            </button>
          )}
        </div>
      </header>

      <SearchPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
