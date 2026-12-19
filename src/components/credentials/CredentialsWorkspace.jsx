"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircle, KeyRound, Plus } from "lucide-react";
import { useDashboardShell } from "@/components/layout/AppShell";
import { useToast } from "@/components/providers/ToastProvider";
import { DashboardStats } from "@/components/credentials/DashboardStats";
import { SearchBar } from "@/components/credentials/SearchBar";
import { FilterBar } from "@/components/credentials/FilterBar";
import { CredentialCard } from "@/components/credentials/CredentialCard";
import { CredentialTable } from "@/components/credentials/CredentialTable";
import { AddCredentialModal } from "@/components/credentials/AddCredentialModal";
import { EditCredentialModal } from "@/components/credentials/EditCredentialModal";
import { ViewCredentialModal } from "@/components/credentials/ViewCredentialModal";
import { DeleteCredentialDialog } from "@/components/credentials/DeleteCredentialDialog";
import { TagManagerModal } from "@/components/credentials/TagManagerModal";
import { CredentialsSkeleton, StatsSkeleton } from "@/components/ui/LoadingSkeletons";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";

export function CredentialsWorkspace({
  showStats = true,
  defaultFavorites = false,
  defaultRecent = false,
  defaultViewMode = "cards",
}) {
  const searchParams = useSearchParams();
  const { registerAddHandler } = useDashboardShell();
  const { toast } = useToast();

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedPlatform, setSelectedPlatform] = useState("");
  const [selectedType, setSelectedType] = useState("");
  const [selectedTag, setSelectedTag] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(defaultFavorites);
  const [recentOnly, setRecentOnly] = useState(defaultRecent);
  const [viewMode, setViewMode] = useState(defaultViewMode);
  const [page, setPage] = useState(1);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [addOpen, setAddOpen] = useState(searchParams.get("add") === "1");
  const [tagManagerOpen, setTagManagerOpen] = useState(false);
  const [viewingCred, setViewingCred] = useState(null);
  const [editingCred, setEditingCred] = useState(null);
  const [deletingCred, setDeletingCred] = useState(null);
  const [copyingId, setCopyingId] = useState("");
  const [togglingFavId, setTogglingFavId] = useState("");

  useEffect(() => {
    const unregister = registerAddHandler(() => setAddOpen(true));
    return unregister;
  }, [registerAddHandler]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const buildCredentialsUrl = useCallback(() => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: "12",
    });
    if (debouncedQuery) params.set("q", debouncedQuery);
    if (selectedPlatform) params.set("platform", selectedPlatform);
    if (selectedType) params.set("type", selectedType);
    if (selectedTag) params.set("tag", selectedTag);
    if (favoritesOnly) params.set("favorites", "true");
    if (recentOnly) params.set("recent", "true");
    return `/api/credentials?${params.toString()}`;
  }, [page, debouncedQuery, selectedPlatform, selectedType, selectedTag, favoritesOnly, recentOnly]);

  const fetchCredentials = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(buildCredentialsUrl(), {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json?.error?.message || "Failed to load credentials.");
        return;
      }
      setData(json.data);
    } catch {
      setError("Network error while loading credentials.");
    } finally {
      setLoading(false);
    }
  }, [buildCredentialsUrl]);

  useEffect(() => {
    let active = true;
    fetch(buildCredentialsUrl(), { cache: "no-store" })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok || !json.ok) {
          setError(json?.error?.message || "Failed to load credentials.");
        } else {
          setError("");
          setData(json.data);
        }
      })
      .catch(() => {
        if (active) setError("Network error while loading credentials.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [buildCredentialsUrl]);

  const handleQuickCopy = async (credential) => {
    const primaryField = credential.presentFields?.includes("apiKey")
      ? "apiKey"
      : credential.presentFields?.[0];
    if (!primaryField) {
      toast({
        title: "No field to copy",
        description: "Open credential details to inspect fields.",
        variant: "info",
      });
      return;
    }

    setCopyingId(credential.id);
    try {
      const res = await fetch(`/api/credentials/${credential.id}/reveal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fieldName: primaryField, intent: "copy" }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        toast({
          title: "Copy failed",
          description: json?.error?.message || "Unable to decrypt secret.",
          variant: "error",
        });
        return;
      }
      await navigator.clipboard.writeText(json.data.value);
      toast({
        title: "Copied to clipboard",
        description: `${credential.platformName} — ${credential.credentialName}`,
      });
    } catch {
      toast({
        title: "Clipboard error",
        description: "Unable to copy credential to clipboard.",
        variant: "error",
      });
    } finally {
      setCopyingId("");
    }
  };

  const handleToggleFavorite = async (credential) => {
    setTogglingFavId(credential.id);
    try {
      const res = await fetch(`/api/credentials/${credential.id}/favorite`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isFavorite: !credential.isFavorite }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        toast({
          title: "Update failed",
          description: json?.error?.message || "Unable to update favorite status.",
          variant: "error",
        });
        return;
      }
      toast({
        title: json.data.credential.isFavorite ? "Added to favorites" : "Removed from favorites",
      });
      fetchCredentials();
    } catch {
      toast({
        title: "Network error",
        description: "Unable to update favorite status.",
        variant: "error",
      });
    } finally {
      setTogglingFavId("");
    }
  };

  const handleClearFilters = () => {
    setQuery("");
    setDebouncedQuery("");
    setSelectedPlatform("");
    setSelectedType("");
    setSelectedTag("");
    setFavoritesOnly(defaultFavorites);
    setRecentOnly(defaultRecent);
    setPage(1);
  };

  const items = data?.items || [];
  const stats = data?.stats;
  const facets = data?.facets;
  const pagination = data?.pagination;

  const hasAnySearchOrFilter =
    Boolean(debouncedQuery) ||
    Boolean(selectedPlatform) ||
    Boolean(selectedType) ||
    Boolean(selectedTag) ||
    favoritesOnly ||
    recentOnly;

  return (
    <div className="space-y-6">
      {showStats ? (
        loading && !data ? (
          <StatsSkeleton />
        ) : (
          <DashboardStats stats={stats} />
        )
      ) : null}

      <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <SearchBar value={query} onChange={setQuery} />
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs font-medium text-zinc-800 transition hover:bg-zinc-100 sm:hidden dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Add API Key
          </button>
        </div>

        <FilterBar
          platforms={facets?.platforms || []}
          tags={facets?.tags || []}
          selectedPlatform={selectedPlatform}
          selectedType={selectedType}
          selectedTag={selectedTag}
          favoritesOnly={favoritesOnly}
          recentOnly={recentOnly}
          viewMode={viewMode}
          onPlatformChange={(val) => {
            setSelectedPlatform(val);
            setPage(1);
          }}
          onTypeChange={(val) => {
            setSelectedType(val);
            setPage(1);
          }}
          onTagChange={(val) => {
            setSelectedTag(val);
            setPage(1);
          }}
          onToggleFavorites={() => {
            setFavoritesOnly((prev) => !prev);
            setPage(1);
          }}
          onToggleRecent={() => {
            setRecentOnly((prev) => !prev);
            setPage(1);
          }}
          onViewModeChange={setViewMode}
          onOpenTagManager={() => setTagManagerOpen(true)}
          onClearFilters={handleClearFilters}
        />
      </div>

      {error ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/20 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={fetchCredentials}
            className="rounded-lg border border-rose-500/30 px-3 py-1 text-xs font-medium hover:bg-rose-500/10"
          >
            Retry
          </button>
        </div>
      ) : null}

      {loading && !data ? (
        <CredentialsSkeleton viewMode={viewMode} />
      ) : items.length === 0 ? (
        hasAnySearchOrFilter ? (
          <EmptyState
            icon={KeyRound}
            title="No matching credentials"
            description="No credentials matched your current search or filter criteria. Try clearing filters or adding a new credential."
            actionLabel="Add API Key"
            onAction={() => setAddOpen(true)}
          />
        ) : (
          <EmptyState
            icon={KeyRound}
            title="Your credential vault is empty"
            description="Store your OpenAI, Anthropic, AWS, Stripe, GitHub, and custom service keys safely with AES-256-GCM envelope encryption."
            actionLabel="Add your first API Key"
            onAction={() => setAddOpen(true)}
          />
        )
      ) : viewMode === "table" ? (
        <CredentialTable
          credentials={items}
          onReveal={setViewingCred}
          onQuickCopy={handleQuickCopy}
          onEdit={setEditingCred}
          onDelete={setDeletingCred}
          onToggleFavorite={handleToggleFavorite}
          copyingId={copyingId}
          togglingFavId={togglingFavId}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {items.map((credential) => (
            <CredentialCard
              key={credential.id}
              credential={credential}
              onReveal={setViewingCred}
              onQuickCopy={handleQuickCopy}
              onEdit={setEditingCred}
              onDelete={setDeletingCred}
              onToggleFavorite={handleToggleFavorite}
              copyingId={copyingId}
              togglingFavId={togglingFavId}
            />
          ))}
        </div>
      )}

      {pagination ? (
        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          pageSize={pagination.pageSize}
          onPageChange={setPage}
        />
      ) : null}

      <AddCredentialModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreated={() => fetchCredentials()}
      />

      <ViewCredentialModal
        credential={viewingCred}
        open={Boolean(viewingCred)}
        onClose={() => setViewingCred(null)}
        onEdit={(cred) => setEditingCred(cred)}
      />

      <EditCredentialModal
        credential={editingCred}
        open={Boolean(editingCred)}
        onClose={() => setEditingCred(null)}
        onUpdated={() => fetchCredentials()}
      />

      <DeleteCredentialDialog
        credential={deletingCred}
        open={Boolean(deletingCred)}
        onClose={() => setDeletingCred(null)}
        onDeleted={() => fetchCredentials()}
      />

      <TagManagerModal
        open={tagManagerOpen}
        onClose={() => setTagManagerOpen(false)}
        onChanged={() => fetchCredentials()}
      />
    </div>
  );
}
