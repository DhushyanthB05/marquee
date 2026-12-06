import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[74svh] max-w-3xl flex-col items-center justify-center px-6 text-center">
      <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-amber/80">
        Reel missing
      </p>
      <h1 className="mt-3 font-display text-8xl tracking-wide text-cream">
        404
      </h1>
      <p className="mt-4 max-w-md leading-relaxed text-muted">
        The projector hums, the screen stays dark — this film isn&apos;t in our
        catalog.
      </p>
      <div className="bulb-row mt-7 w-52 opacity-70" />
      <Link
        href="/"
        className="mt-9 rounded-full bg-amber px-6 py-2.5 text-sm font-semibold text-ink transition-all hover:bg-amber-soft hover:shadow-[0_0_36px_rgba(232,163,61,0.4)]"
      >
        Back to the marquee
      </Link>
    </div>
  );
}
