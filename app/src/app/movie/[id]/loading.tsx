export default function MovieLoading() {
  return (
    <div className="animate-fade-in">
      <div className="relative h-[78svh] min-h-[560px] bg-surface">
        <div className="absolute inset-0 animate-pulse bg-gradient-to-t from-ink via-surface to-surface-2" />
        <div className="absolute inset-x-0 bottom-0 mx-auto flex max-w-7xl items-end gap-8 px-6 pb-16 md:px-10">
          <div className="hidden h-[345px] w-[230px] animate-pulse rounded-2xl bg-surface-2 md:block" />
          <div className="flex-1 space-y-4 pb-2">
            <div className="h-3 w-40 animate-pulse rounded bg-surface-2" />
            <div className="h-12 w-2/3 animate-pulse rounded bg-surface-2" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-surface-2" />
            <div className="h-9 w-64 animate-pulse rounded-full bg-surface-2" />
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-7xl space-y-3 px-6 py-10 md:px-10">
        <div className="h-4 w-32 animate-pulse rounded bg-surface" />
        <div className="h-3 w-3/4 animate-pulse rounded bg-surface" />
        <div className="h-3 w-2/3 animate-pulse rounded bg-surface" />
      </div>
    </div>
  );
}
