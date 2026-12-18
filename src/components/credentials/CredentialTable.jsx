"use client";

import { Copy, Eye, Pencil, Trash2 } from "lucide-react";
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

export function CredentialTable({
  credentials,
  onReveal,
  onQuickCopy,
  onEdit,
  onDelete,
  onToggleFavorite,
  copyingId,
  togglingFavId,
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <table className="w-full min-w-[780px] text-left text-sm">
        <thead className="border-b border-zinc-200 bg-zinc-50/80 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
          <tr>
            <th className="px-4 py-3">Platform / Credential</th>
            <th className="px-4 py-3">Masked Key</th>
            <th className="px-4 py-3">Tags</th>
            <th className="px-4 py-3">Created</th>
            <th className="px-4 py-3">Updated</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-900">
          {credentials.map((credential) => (
            <tr
              key={credential.id}
              className="transition hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40"
            >
              <td className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <PlatformBadge
                    platformName={credential.platformName}
                    platformSlug={credential.platformSlug}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100">
                      {credential.credentialName}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400">
                      {credential.platformName}
                    </div>
                  </div>
                </div>
              </td>
              <td className="px-4 py-3 font-mono text-xs text-zinc-600 dark:text-zinc-300">
                {credential.maskedPreview || "••••••••••••••••"}
              </td>
              <td className="px-4 py-3">
                <div className="flex flex-wrap gap-1">
                  {(credential.tags || []).slice(0, 3).map((tag) => (
                    <TagPill key={tag.id} name={tag.name} />
                  ))}
                  {credential.tags?.length > 3 ? (
                    <span className="text-xs text-zinc-400">+{credential.tags.length - 3}</span>
                  ) : null}
                </div>
              </td>
              <td className="px-4 py-3 text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                {formatShortDate(credential.createdAt)}
              </td>
              <td className="px-4 py-3 text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                {formatShortDate(credential.updatedAt)}
              </td>
              <td className="px-4 py-3">
                <div className="flex items-center justify-end gap-1">
                  <FavoriteButton
                    isFavorite={credential.isFavorite}
                    disabled={togglingFavId === credential.id}
                    onToggle={() => onToggleFavorite(credential)}
                  />
                  <button
                    type="button"
                    onClick={() => onReveal(credential)}
                    className="rounded-md p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    title="Reveal"
                    aria-label={`Reveal ${credential.credentialName}`}
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuickCopy(credential)}
                    disabled={copyingId === credential.id}
                    className="rounded-md p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    title="Copy primary secret"
                    aria-label={`Copy ${credential.credentialName}`}
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onEdit(credential)}
                    className="rounded-md p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    title="Edit"
                    aria-label={`Edit ${credential.credentialName}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(credential)}
                    className="rounded-md p-1.5 text-zinc-500 transition hover:bg-rose-500/10 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400"
                    title="Delete"
                    aria-label={`Delete ${credential.credentialName}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
