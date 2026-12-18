"use client";

import { Clock, LayoutGrid, List, Star, Tag } from "lucide-react";
import { CREDENTIAL_TYPES } from "@/lib/platforms";
import { cn } from "@/lib/cn";

export function FilterBar({
  platforms = [],
  tags = [],
  selectedPlatform,
  selectedType,
  selectedTag,
  favoritesOnly,
  recentOnly,
  viewMode,
  onPlatformChange,
  onTypeChange,
  onTagChange,
  onToggleFavorites,
  onToggleRecent,
  onViewModeChange,
  onOpenTagManager,
  onClearFilters,
}) {
  const hasActiveFilters =
    Boolean(selectedPlatform) ||
    Boolean(selectedType) ||
    Boolean(selectedTag) ||
    favoritesOnly ||
    recentOnly;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        value={selectedPlatform}
        onChange={(e) => onPlatformChange(e.target.value)}
        aria-label="Filter by platform"
        className="h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:focus:border-zinc-400"
      >
        <option value="">All Platforms</option>
        {platforms.map((p) => (
          <option key={p.name} value={p.name}>
            {p.name} ({p.count})
          </option>
        ))}
      </select>

      <select
        value={selectedType}
        onChange={(e) => onTypeChange(e.target.value)}
        aria-label="Filter by credential type"
        className="h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:focus:border-zinc-400"
      >
        <option value="">All Types</option>
        {CREDENTIAL_TYPES.map((type) => (
          <option key={type.value} value={type.value}>
            {type.label}
          </option>
        ))}
      </select>

      <select
        value={selectedTag}
        onChange={(e) => onTagChange(e.target.value)}
        aria-label="Filter by tag"
        className="h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:focus:border-zinc-400"
      >
        <option value="">All Tags</option>
        {tags.map((t) => (
          <option key={t.id} value={t.name}>
            {t.name} ({t.count})
          </option>
        ))}
      </select>

      <button
        type="button"
        onClick={onToggleFavorites}
        aria-pressed={favoritesOnly}
        className={cn(
          "inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition",
          favoritesOnly
            ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
            : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
        )}
      >
        <Star className={cn("h-3.5 w-3.5", favoritesOnly && "fill-amber-500 text-amber-500")} />
        Favorites
      </button>

      <button
        type="button"
        onClick={onToggleRecent}
        aria-pressed={recentOnly}
        className={cn(
          "inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition",
          recentOnly
            ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
            : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
        )}
      >
        <Clock className="h-3.5 w-3.5" />
        Recently Updated
      </button>

      {onOpenTagManager ? (
        <button
          type="button"
          onClick={onOpenTagManager}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
        >
          <Tag className="h-3.5 w-3.5" />
          Manage Tags
        </button>
      ) : null}

      {hasActiveFilters ? (
        <button
          type="button"
          onClick={onClearFilters}
          className="h-9 px-2 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          Reset
        </button>
      ) : null}

      <div className="ml-auto flex items-center rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-950">
        <button
          type="button"
          onClick={() => onViewModeChange("cards")}
          aria-label="Card view"
          aria-pressed={viewMode === "cards"}
          className={cn(
            "rounded-md p-1.5 transition",
            viewMode === "cards"
              ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
              : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          )}
        >
          <LayoutGrid className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onViewModeChange("table")}
          aria-label="Table view"
          aria-pressed={viewMode === "table"}
          className={cn(
            "rounded-md p-1.5 transition",
            viewMode === "table"
              ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
              : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          )}
        >
          <List className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
