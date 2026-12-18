"use client";

import { CalendarClock, Copy, Eye, Pencil, Trash2 } from "lucide-react";
import { PlatformBadge } from "@/components/ui/PlatformBadge";
import { TagPill } from "@/components/ui/TagPill";
import { FavoriteButton } from "@/components/ui/FavoriteButton";

function formatShortDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function CredentialCard({
  credential,
  onReveal,
  onQuickCopy,
  onEdit,
  onDelete,
  onToggleFavorite,
  copyingId,
  togglingFavId,
}) {
  const isExpired = Boolean(credential.isExpired);

  return (
    <article className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-4 transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <PlatformBadge
              platformName={credential.platformName}
              platformSlug={credential.platformSlug}
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {credential.platformName}
              </p>
              <h3 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {credential.credentialName}
              </h3>
            </div>
          </div>
          <FavoriteButton
            isFavorite={credential.isFavorite}
            disabled={togglingFavId === credential.id}
            onToggle={() => onToggleFavorite(credential)}
          />
        </div>

        <div className="mt-3.5 flex items-center justify-between gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50 px-3 py-2 dark:border-zinc-800/80 dark:bg-zinc-900/70">
          <span className="truncate font-mono text-xs text-zinc-600 dark:text-zinc-300">
            {credential.maskedPreview || "••••••••••••••••"}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onReveal(credential)}
              className="rounded-md p-1 text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              title="Reveal credential fields"
              aria-label={`Reveal ${credential.credentialName}`}
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onQuickCopy(credential)}
              disabled={copyingId === credential.id}
              className="rounded-md p-1 text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              title="Copy primary secret"
              aria-label={`Copy ${credential.credentialName}`}
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {credential.tags?.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {credential.tags.slice(0, 4).map((tag) => (
              <TagPill key={tag.id} name={tag.name} />
            ))}
            {credential.tags.length > 4 ? (
              <span className="px-1 text-[11px] text-zinc-400">
                +{credential.tags.length - 4}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 text-[11px] text-zinc-500 dark:border-zinc-900 dark:text-zinc-400">
        <div className="space-y-0.5 tabular-nums">
          <div>Created {formatShortDate(credential.createdAt)}</div>
          <div className="flex items-center gap-2">
            <span>Updated {formatShortDate(credential.updatedAt)}</span>
            {credential.expiresAt ? (
              <span
                className={`inline-flex items-center gap-0.5 ${
                  isExpired ? "font-medium text-rose-500" : ""
                }`}
              >
                <CalendarClock className="h-3 w-3" />
                {isExpired ? "Expired" : `Exp ${formatShortDate(credential.expiresAt)}`}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onEdit(credential)}
            className="rounded-md p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
            title="Edit credential"
            aria-label={`Edit ${credential.credentialName}`}
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(credential)}
            className="rounded-md p-1.5 text-zinc-500 transition hover:bg-rose-500/10 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400"
            title="Delete credential"
            aria-label={`Delete ${credential.credentialName}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
}
