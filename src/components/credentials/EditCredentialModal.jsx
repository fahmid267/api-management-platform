"use client";

import { useState } from "react";
import { AlertCircle, Eye, EyeOff, Loader2, Plus, RotateCcw, Star, Trash2, X } from "lucide-react";
import { CREDENTIAL_TYPES, SECRET_FIELD_LABELS, SUGGESTED_TAGS } from "@/lib/platforms";
import { TagPill } from "@/components/ui/TagPill";
import { useToast } from "@/components/providers/ToastProvider";

const SECRET_FIELDS = [
  "apiKey",
  "clientId",
  "clientSecret",
  "accessToken",
  "refreshToken",
  "additionalSecret",
];

function buildInitialFieldState(presentFields = []) {
  const presentSet = new Set(presentFields);
  const state = {};
  for (const field of SECRET_FIELDS) {
    state[field] = {
      isStored: presentSet.has(field),
      mode: presentSet.has(field) ? "keep" : "none",
      value: "",
      visible: false,
    };
  }
  return state;
}

function EditCredentialForm({ credential, onClose, onUpdated }) {
  const { toast } = useToast();
  const [platformName, setPlatformName] = useState(credential.platformName || "");
  const [credentialName, setCredentialName] = useState(credential.credentialName || "");
  const [credentialType, setCredentialType] = useState(credential.credentialType || "API_KEY");
  const [description, setDescription] = useState(credential.description || "");
  const [expiresAt, setExpiresAt] = useState(
    credential.expiresAt ? credential.expiresAt.slice(0, 10) : ""
  );
  const [isFavorite, setIsFavorite] = useState(Boolean(credential.isFavorite));
  const [tags, setTags] = useState(() => (credential.tags || []).map((t) => t.name));
  const [tagInput, setTagInput] = useState("");
  const [secretState, setSecretState] = useState(() =>
    buildInitialFieldState(credential.presentFields || [])
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const setFieldMode = (fieldName, mode) => {
    setSecretState((prev) => ({
      ...prev,
      [fieldName]: {
        ...prev[fieldName],
        mode,
        value: mode === "replace" ? prev[fieldName].value : "",
      },
    }));
  };

  const setFieldValue = (fieldName, value) => {
    setSecretState((prev) => ({
      ...prev,
      [fieldName]: {
        ...prev[fieldName],
        value,
      },
    }));
  };

  const toggleFieldVisible = (fieldName) => {
    setSecretState((prev) => ({
      ...prev,
      [fieldName]: {
        ...prev[fieldName],
        visible: !prev[fieldName].visible,
      },
    }));
  };

  const addTag = (raw) => {
    const clean = raw.trim();
    if (!clean) return;
    if (!tags.includes(clean) && tags.length < 15) {
      setTags((prev) => [...prev, clean]);
    }
    setTagInput("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!platformName.trim() || !credentialName.trim()) {
      setError("Platform name and credential name are required.");
      return;
    }

    const fieldUpdates = {};
    for (const fieldName of SECRET_FIELDS) {
      const state = secretState[fieldName];
      if (state.mode === "replace") {
        if (!state.value.trim()) {
          setError(`Enter a new value for ${SECRET_FIELD_LABELS[fieldName]} or keep it unchanged.`);
          return;
        }
        fieldUpdates[fieldName] = { action: "replace", value: state.value.trim() };
      } else if (state.mode === "remove") {
        fieldUpdates[fieldName] = { action: "remove" };
      } else if (state.isStored) {
        fieldUpdates[fieldName] = { action: "keep" };
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/credentials/${credential.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platformName: platformName.trim(),
          credentialName: credentialName.trim(),
          credentialType,
          description: description.trim() || null,
          expiresAt: expiresAt || null,
          isFavorite,
          tags,
          fieldUpdates,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json?.error?.message || "Unable to update credential.");
        return;
      }

      toast({
        title: "Credential updated",
        description: `${json.data.credential.platformName} — ${json.data.credential.credentialName}`,
      });
      onUpdated(json.data.credential);
      onClose();
    } catch {
      setError("Network error while updating credential.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs"
        onClick={() => !submitting && onClose()}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-cred-title"
        className="relative z-10 max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 id="edit-cred-title" className="text-lg font-semibold tracking-tight">
              Edit Credential
            </h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Existing secrets remain encrypted and untouched unless you explicitly replace or
              remove them.
            </p>
          </div>
          <button
            type="button"
            onClick={() => !submitting && onClose()}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error ? (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Platform Name *
              </label>
              <input
                type="text"
                value={platformName}
                onChange={(e) => setPlatformName(e.target.value)}
                required
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Credential Name *
              </label>
              <input
                type="text"
                value={credentialName}
                onChange={(e) => setCredentialName(e.target.value)}
                required
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Credential Type
              </label>
              <select
                value={credentialType}
                onChange={(e) => setCredentialType(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
              >
                {CREDENTIAL_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Expiration Date
              </label>
              <input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
              />
            </div>
            <div className="flex items-end pb-0.5">
              <label className="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={isFavorite}
                  onChange={(e) => setIsFavorite(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-zinc-300"
                />
                <Star className={`h-3.5 w-3.5 ${isFavorite ? "fill-amber-500 text-amber-500" : ""}`} />
                Favorite
              </label>
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50/60 p-4 dark:border-zinc-800 dark:bg-zinc-900/30">
            <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
              Secret Fields (Masked by Default)
            </h3>
            {SECRET_FIELDS.map((fieldName) => {
              const state = secretState[fieldName];
              const label = SECRET_FIELD_LABELS[fieldName];

              return (
                <div
                  key={fieldName}
                  className="rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      {label}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {state.mode === "keep" ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setFieldMode(fieldName, "replace")}
                            className="rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
                          >
                            Replace
                          </button>
                          <button
                            type="button"
                            onClick={() => setFieldMode(fieldName, "remove")}
                            className="inline-flex items-center gap-1 rounded-md border border-rose-500/20 px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                          >
                            <Trash2 className="h-3 w-3" />
                            Remove
                          </button>
                        </>
                      ) : state.mode === "none" ? (
                        <button
                          type="button"
                          onClick={() => setFieldMode(fieldName, "replace")}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
                        >
                          <Plus className="h-3 w-3" />
                          Add {label}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setFieldMode(fieldName, state.isStored ? "keep" : "none")
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Undo
                        </button>
                      )}
                    </div>
                  </div>

                  {state.mode === "keep" ? (
                    <p className="mt-1.5 font-mono text-xs text-zinc-400">
                      •••••••••••••••••••• (unchanged)
                    </p>
                  ) : state.mode === "remove" ? (
                    <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                      Will be permanently removed when you save.
                    </p>
                  ) : state.mode === "replace" ? (
                    <div className="relative mt-2">
                      <input
                        type={state.visible ? "text" : "password"}
                        value={state.value}
                        onChange={(e) => setFieldValue(fieldName, e.target.value)}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder={`Enter new ${label}`}
                        className="w-full rounded-lg border border-zinc-200 bg-white py-1.5 pl-3 pr-9 font-mono text-xs outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
                      />
                      <button
                        type="button"
                        onClick={() => toggleFieldVisible(fieldName)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
                      >
                        {state.visible ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  ) : (
                    <p className="mt-1.5 text-xs text-zinc-400">Not provided</p>
                  )}
                </div>
              );
            })}
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Tags</label>
            <div className="mt-1.5 flex gap-2">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addTag(tagInput);
                  }
                }}
                placeholder="Add tag..."
                className="h-9 flex-1 rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
              />
              <button
                type="button"
                onClick={() => addTag(tagInput)}
                className="rounded-lg border border-zinc-200 px-3 text-xs font-medium hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
              >
                Add
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SUGGESTED_TAGS.filter((t) => !tags.includes(t)).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => addTag(t)}
                  className="rounded-md border border-dashed border-zinc-300 px-2 py-0.5 text-[11px] text-zinc-500 hover:border-zinc-500 dark:border-zinc-700 dark:text-zinc-400"
                >
                  + {t}
                </button>
              ))}
            </div>
            {tags.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {tags.map((t) => (
                  <TagPill
                    key={t}
                    name={t}
                    onRemove={() => setTags((prev) => prev.filter((item) => item !== t))}
                  />
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => !submitting && onClose()}
              className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              {submitting ? "Saving changes..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function EditCredentialModal({ credential, open, onClose, onUpdated }) {
  if (!open || !credential) return null;

  return (
    <EditCredentialForm
      key={`${credential.id}-${credential.updatedAt}`}
      credential={credential}
      onClose={onClose}
      onUpdated={onUpdated}
    />
  );
}
