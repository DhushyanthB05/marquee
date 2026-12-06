import type { Metadata } from "next";
import { getStats } from "@/lib/data";

export const metadata: Metadata = {
  title: "Model card",
  description:
    "Dataset, models and evaluation metrics behind Marquee's hybrid movie recommender.",
};

const RMSE_ORDER = [
  "svd",
  "item_item_cf",
  "user_mean",
  "item_mean",
  "global_mean",
] as const;

const RANK_ORDER = ["popularity", "content", "cf", "svd", "hybrid"] as const;

const LABELS: Record<string, string> = {
  svd: "SVD (32-dim latent factors)",
  item_item_cf: "Item-item collaborative filtering",
  user_mean: "User mean (baseline)",
  item_mean: "Item mean (baseline)",
  global_mean: "Global mean (baseline)",
  popularity: "Popularity (baseline)",
  content: "Content-based (TF-IDF + genre taste)",
  cf: "Item-item CF (kNN, k=20)",
  hybrid: "Hybrid blend (0.45 CF · 0.40 SVD · 0.15 content)",
};

export default async function AboutPage() {
  const stats = await getStats();
  const eval_ = stats.evaluation;

  return (
    <div className="mx-auto max-w-4xl px-6 pb-20 pt-28 md:px-10">
      <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-amber/80">
        How the marquee picks your films
      </p>
      <h1 className="mt-1 font-display text-5xl tracking-wide text-cream md:text-6xl">
        Model card
      </h1>
      <div className="bulb-row mt-4 max-w-md opacity-70" />

      {/* dataset */}
      <section className="mt-12 grid gap-4 sm:grid-cols-4">
        {[
          ["Ratings", stats.dataset.ratings.toLocaleString()],
          ["Users", stats.dataset.users.toLocaleString()],
          ["Movies", stats.dataset.movies.toLocaleString()],
          ["Sparsity", `${stats.dataset.sparsity_pct}%`],
        ].map(([label, value]) => (
          <div
            key={label}
            className="rounded-2xl border border-line bg-surface/60 p-5"
          >
            <p className="font-display text-3xl text-amber">{value}</p>
            <p className="mt-1 text-xs uppercase tracking-wider text-muted">
              {label}
            </p>
          </div>
        ))}
      </section>
      <p className="mt-4 text-sm leading-relaxed text-muted">
        Trained on{" "}
        <a
          className="text-amber-soft underline decoration-amber/40 underline-offset-4 hover:text-amber"
          href="https://grouplens.org/datasets/movielens/"
          target="_blank"
          rel="noreferrer"
        >
          {stats.dataset.source}
        </a>
        . Per-user random 80/20 holdout, seeded; relevance threshold ≥{" "}
        {String(stats.evaluation.split.relevance_threshold)}. Production
        artifacts are re-fit on 100% of ratings.
      </p>

      {/* ranking */}
      <section className="mt-14">
        <h2 className="font-display text-3xl tracking-wide text-cream">
          Ranking quality
        </h2>
        <p className="mt-2 text-sm text-muted">
          Precision@10 / Recall@10 / NDCG@10 over{" "}
          {String(stats.evaluation.split.users_evaluated)} evaluated users.
        </p>
        <div className="mt-5 overflow-hidden rounded-2xl border border-line">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-surface/80 text-left text-xs uppercase tracking-wider text-muted">
                <th className="px-5 py-3 font-medium">Model</th>
                <th className="px-5 py-3 text-right font-medium">P@10</th>
                <th className="px-5 py-3 text-right font-medium">R@10</th>
                <th className="px-5 py-3 text-right font-medium">NDCG@10</th>
              </tr>
            </thead>
            <tbody>
              {RANK_ORDER.map((name) => {
                const m = eval_.ranking[name];
                if (!m) return null;
                const isHybrid = name === "hybrid";
                return (
                  <tr
                    key={name}
                    className={`border-t border-line/60 ${
                      isHybrid ? "bg-amber/5 text-cream" : "text-cream/85"
                    }`}
                  >
                    <td className="px-5 py-3">
                      {LABELS[name]}
                      {isHybrid && (
                        <span className="ml-2 rounded-full bg-amber/15 px-2 py-0.5 text-[10px] uppercase tracking-wider text-amber">
                          best
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right font-mono">
                      {m["precision@10"].toFixed(3)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono">
                      {m["recall@10"].toFixed(3)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono">
                      {m["ndcg@10"].toFixed(3)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* rmse */}
      <section className="mt-14">
        <h2 className="font-display text-3xl tracking-wide text-cream">
          Rating prediction (RMSE ↓)
        </h2>
        <div className="mt-5 space-y-2">
          {RMSE_ORDER.map((name) => {
            const v = eval_.rmse[name];
            if (v === undefined) return null;
            const isModel = name === "svd" || name === "item_item_cf";
            const pct = Math.min(100, (v / 1.1) * 100);
            return (
              <div key={name} className="flex items-center gap-4">
                <span className="w-56 shrink-0 text-sm text-cream/85">
                  {LABELS[name]}
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                  <div
                    className={`h-full rounded-full ${
                      isModel
                        ? "bg-gradient-to-r from-amber/60 to-amber"
                        : "bg-surface-2"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-16 text-right font-mono text-sm text-muted">
                  {v.toFixed(4)}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* coverage */}
      <section className="mt-14 rounded-2xl border border-line bg-surface/60 p-6">
        <h2 className="font-display text-2xl tracking-wide text-cream">
          Catalog coverage
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          The ranking models surfaced{" "}
          <span className="text-amber">{eval_.catalog_coverage_pct}%</span> of
          the catalog in users&apos; top-10 lists during evaluation — a healthy
          balance between consensus hits and long-tail discovery.
        </p>
      </section>

      <p className="mt-12 text-xs leading-relaxed text-muted/80">
        Metrics computed offline by <code className="text-cream/70">ml/pipeline.py</code>{" "}
        and exported to <code className="text-cream/70">stats.json</code>; this
        page reads that artifact directly. Tuning experiments live in{" "}
        <code className="text-cream/70">ml/diagnostics/</code>.
      </p>
    </div>
  );
}
