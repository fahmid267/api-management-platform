"use client";

import { Check, Copy, Eye, EyeOff, Loader2 } from "lucide-react";

export function RevealableField({
  label,
  isProvided,
  revealedValue,
  isRevealing = false,
  isCopying = false,
  copied = false,
  maskedPlaceholder = "••••••••••••••••••••",
  onToggleReveal,
  onCopy,
}) {
  if (!isProvided) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2.5 dark:border-zinc-800/80 dark:bg-zinc-900/40">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</p>
          <p className="mt-0.5 text-sm text-zinc-400 dark:text-zinc-500">Not provided</p>
        </div>
      </div>
    );
  }

  const isVisible = typeof revealedValue === "string";

  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleReveal}
            disabled={isRevealing}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            aria-label={isVisible ? `Hide ${label}` : `Reveal ${label}`}
          >
            {isRevealing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : isVisible ? (
              <EyeOff className="h-3.5 w-3.5" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
            <span>{isVisible ? "Hide" : "Reveal"}</span>
          </button>
          <button
            type="button"
            onClick={onCopy}
            disabled={isCopying}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            aria-label={`Copy ${label}`}
          >
            {isCopying ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>
      </div>
      <div className="mt-2 overflow-x-auto rounded-md bg-zinc-100/80 px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">
        {isVisible ? (
          <span className="break-all select-all">{revealedValue}</span>
        ) : (
          <span className="text-zinc-500 dark:text-zinc-400">{maskedPlaceholder}</span>
        )}
      </div>
    </div>
  );
}
