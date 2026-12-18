"use client";

import { useState } from "react";
import { AlertTriangle, Loader2, X } from "lucide-react";
import { useToast } from "@/components/providers/ToastProvider";

export function DeleteCredentialDialog({ credential, open, onClose, onDeleted }) {
  const { toast } = useToast();
  const [deleting, setDeleting] = useState(false);

  if (!open || !credential) return null;

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/credentials/${credential.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        toast({
          title: "Delete failed",
          description: json?.error?.message || "Unable to delete credential.",
          variant: "error",
        });
        return;
      }

      toast({
        title: "Credential deleted",
        description: `${credential.platformName} — ${credential.credentialName} was permanently removed.`,
      });
      onDeleted(credential.id);
      onClose();
    } catch {
      toast({
        title: "Network error",
        description: "Unable to delete credential.",
        variant: "error",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-cred-title"
        className="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="flex items-start justify-between">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h2 id="delete-cred-title" className="mt-4 text-base font-semibold">
          Delete credential permanently?
        </h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          You are about to delete{" "}
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
            {credential.platformName} — {credential.credentialName}
          </span>
          . Its encrypted secrets and wrapped data encryption key will be deleted immediately from
          PostgreSQL.
        </p>
        <p className="mt-2 rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          Note: Automated database point-in-time backups may retain encrypted snapshots until the
          configured backup retention window expires.
        </p>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmDelete}
            disabled={deleting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {deleting ? "Deleting..." : "Delete Credential"}
          </button>
        </div>
      </div>
    </div>
  );
}
