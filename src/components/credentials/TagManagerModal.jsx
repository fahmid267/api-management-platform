"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus, Trash2, X } from "lucide-react";
import { useToast } from "@/components/providers/ToastProvider";

export function TagManagerModal({ open, onClose, onChanged }) {
  const { toast } = useToast();
  const [tags, setTags] = useState([]);
  const [loading, setLoading] = useState(false);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  const loadTags = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/tags");
      const json = await res.json();
      if (res.ok && json.ok) {
        setTags(json.data.tags || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch("/api/tags")
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (active && ok && json.ok) {
          setTags(json.data.tags || []);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        toast({
          title: "Unable to create tag",
          description: json?.error?.message || "Tag error",
          variant: "error",
        });
        return;
      }
      setNewName("");
      await loadTags();
      onChanged?.();
      toast({ title: "Tag created" });
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (tag) => {
    const res = await fetch(`/api/tags/${tag.id}`, { method: "DELETE" });
    const json = await res.json();
    if (res.ok && json.ok) {
      setTags((prev) => prev.filter((t) => t.id !== tag.id));
      onChanged?.();
      toast({ title: `Deleted tag "${tag.name}"` });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tag-manager-title"
        className="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="flex items-center justify-between">
          <h2 id="tag-manager-title" className="text-base font-semibold">
            Manage Tags
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="mt-4 flex gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New tag name (e.g. Production)"
            maxLength={40}
            className="h-9 flex-1 rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
          />
          <button
            type="submit"
            disabled={creating || !newName.trim()}
            className="inline-flex h-9 items-center gap-1 rounded-lg bg-zinc-900 px-3 text-xs font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
          >
            {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Add
          </button>
        </form>

        <div className="mt-4 max-h-64 space-y-1.5 overflow-y-auto">
          {loading ? (
            <p className="py-6 text-center text-xs text-zinc-500">Loading tags...</p>
          ) : tags.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-500">
              No tags yet. Tags help organize credentials across environments.
            </p>
          ) : (
            tags.map((tag) => (
              <div
                key={tag.id}
                className="flex items-center justify-between rounded-lg border border-zinc-200 px-3 py-2 text-sm dark:border-zinc-800"
              >
                <div>
                  <span className="font-medium">{tag.name}</span>
                  <span className="ml-2 text-xs text-zinc-400">
                    ({tag.credentialCount})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(tag)}
                  className="rounded p-1 text-zinc-400 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                  aria-label={`Delete tag ${tag.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
