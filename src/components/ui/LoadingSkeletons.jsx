export function StatsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="h-24 animate-pulse rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950"
        >
          <div className="h-3 w-24 rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="mt-4 h-6 w-14 rounded bg-zinc-200 dark:bg-zinc-800" />
        </div>
      ))}
    </div>
  );
}

export function CredentialsSkeleton({ viewMode = "cards" }) {
  if (viewMode === "table") {
    return (
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="flex items-center justify-between border-b border-zinc-100 px-4 py-3.5 last:border-none dark:border-zinc-900"
          >
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800" />
              <div className="space-y-1.5">
                <div className="h-3.5 w-36 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-3 w-24 animate-pulse rounded bg-zinc-100 dark:bg-zinc-900" />
              </div>
            </div>
            <div className="h-4 w-32 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div
          key={i}
          className="h-44 animate-pulse rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950"
        >
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
            <div className="space-y-1.5">
              <div className="h-3.5 w-32 rounded bg-zinc-200 dark:bg-zinc-800" />
              <div className="h-3 w-20 rounded bg-zinc-100 dark:bg-zinc-900" />
            </div>
          </div>
          <div className="mt-5 h-8 w-full rounded-lg bg-zinc-100 dark:bg-zinc-900" />
          <div className="mt-4 h-4 w-28 rounded bg-zinc-100 dark:bg-zinc-900" />
        </div>
      ))}
    </div>
  );
}
