import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Bebas_Neue, Inter, Playfair_Display } from "next/font/google";
import "./globals.css";

import { Nav } from "@/components/Nav";
import { SmoothScroll } from "@/components/SmoothScroll";
import { TasteQuiz } from "@/components/TasteQuiz";
import { ProfileProvider } from "@/lib/profile";

const bebas = Bebas_Neue({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-bebas",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
});

export const viewport: Viewport = {
  themeColor: "#0a0a0c",
};

export const metadata: Metadata = {
  title: {
    default: "Marquee — Tonight's feature.",
    template: "%s — Marquee",
  },
  description:
    "A hybrid movie recommender: collaborative filtering + content signals + SVD taste matching, trained on 100k real ratings. Your next favorite film, already ranked.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${bebas.variable} ${inter.variable} ${playfair.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <ProfileProvider>
          <Nav />
          <SmoothScroll>
            <main className="flex-1">{children}</main>
          <footer className="mt-24 border-t border-line/60 px-6 pb-12 pt-10 text-sm text-muted md:px-10">
            <div className="mx-auto flex max-w-7xl flex-col gap-6">
              <div className="flex items-center gap-3">
                <span className="font-display text-2xl tracking-[0.28em] text-cream">
                  MARQUEE
                </span>
                <span className="bulb-row w-24 animate-bulb" />
              </div>
              <p className="max-w-2xl leading-relaxed">
                Recommendations computed from the{" "}
                <a
                  className="text-amber-soft underline decoration-amber/40 underline-offset-4 hover:text-amber"
                  href="https://grouplens.org/datasets/movielens/"
                  target="_blank"
                  rel="noreferrer"
                >
                  MovieLens
                </a>{" "}
                dataset (GroupLens Research) via item-item collaborative
                filtering, TF-IDF content signals and SVD taste vectors.
              </p>
              <p className="leading-relaxed">
                This product uses the{" "}
                <a
                  className="text-amber-soft underline decoration-amber/40 underline-offset-4 hover:text-amber"
                  href="https://www.themoviedb.org/"
                  target="_blank"
                  rel="noreferrer"
                >
                  TMDB
                </a>{" "}
                API but is not endorsed or certified by TMDB.
              </p>
              <div className="flex items-center justify-between text-xs">
                <span>© 2026 Marquee — a portfolio project.</span>
                <Link className="hover:text-cream" href="/about">
                  Model card
                </Link>
              </div>
            </div>
          </footer>
          </SmoothScroll>
          <TasteQuiz />
        </ProfileProvider>
      </body>
    </html>
  );
}
