"use client";

import { Star } from "lucide-react";
import { cn } from "@/lib/cn";

export function FavoriteButton({ isFavorite, disabled = false, onToggle, size = "sm" }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-label={isFavorite ? "Remove from favorites" : "Add to favorites"}
      aria-pressed={isFavorite}
      className={cn(
        "inline-flex items-center justify-center rounded-md transition disabled:opacity-50",
        size === "sm" ? "p-1.5" : "p-2",
        isFavorite
          ? "text-amber-500 hover:bg-amber-500/10"
          : "text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
      )}
    >
      <Star className={cn("h-4 w-4", isFavorite && "fill-amber-500")} />
    </button>
  );
}
