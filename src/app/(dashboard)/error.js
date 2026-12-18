"use client";

import { AlertCircle, RotateCcw } from "lucide-react";

export default function DashboardError({ error, reset }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-rose-500/20 bg-white p-10 text-center dark:bg-zinc-950">
      <AlertCircle className="h-8 w-8 text-rose-500" />
      <h2 className="mt-3 text-base font-semibold">Something went wrong</h2>
      <p className="mt-1 max-w-md text-xs text-zinc-500 dark:text-zinc-400">
        {error?.message || "An unexpected error occurred while loading this view."}
      </p>
      <button
        type="button"
        onClick={() => reset()}
        className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        Try again
      </button>
    </div>
  );
}
