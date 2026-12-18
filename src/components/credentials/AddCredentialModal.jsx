"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Plus, Star, X } from "lucide-react";
import { createCredentialSchema } from "@/lib/validation";
import { CREDENTIAL_TYPES, PLATFORM_PRESETS, SUGGESTED_TAGS } from "@/lib/platforms";
import { TagPill } from "@/components/ui/TagPill";
import { useToast } from "@/components/providers/ToastProvider";

function SecretInput({
  id,
  label,
  required = false,
  placeholder,
  registerProps,
  error,
  visible,
  onToggleVisible,
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
        {label} {required ? <span className="text-rose-500">*</span> : null}
      </label>
      <div className="relative mt-1.5">
        <input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          {...registerProps}
          className="w-full rounded-lg border border-zinc-200 bg-white py-2 pl-3 pr-10 font-mono text-xs outline-none transition focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
        />
        <button
          type="button"
          onClick={onToggleVisible}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
        >
          {visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>
      </div>
      {error ? <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{error}</p> : null}
    </div>
  );
}

export function AddCredentialModal({ open, onClose, onCreated }) {
  const { toast } = useToast();
  const [serverError, setServerError] = useState("");
  const [tagInput, setTagInput] = useState("");
  const [showOptionalSecrets, setShowOptionalSecrets] = useState(false);
  const [visibleMap, setVisibleMap] = useState({});

  const {
    register,
    control,
    handleSubmit,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(createCredentialSchema),
    defaultValues: {
      platformName: "",
      credentialName: "",
      credentialType: "API_KEY",
      requireApiKey: true,
      apiKey: "",
      clientId: "",
      clientSecret: "",
      accessToken: "",
      refreshToken: "",
      additionalSecret: "",
      description: "",
      tags: [],
      expiresAt: "",
      isFavorite: false,
    },
  });

  const requireApiKey = useWatch({ control, name: "requireApiKey" });
  const currentTags = useWatch({ control, name: "tags" }) || [];
  const isFavorite = useWatch({ control, name: "isFavorite" });

  if (!open) return null;

  const toggleVisibility = (field) => {
    setVisibleMap((prev) => ({ ...prev, [field]: !prev[field] }));
  };

  const addTag = (rawTag) => {
    const clean = rawTag.trim();
    if (!clean) return;
    if (!currentTags.includes(clean) && currentTags.length < 15) {
      setValue("tags", [...currentTags, clean], { shouldDirty: true });
    }
    setTagInput("");
  };

  const removeTag = (tagToRemove) => {
    setValue(
      "tags",
      currentTags.filter((t) => t !== tagToRemove),
      { shouldDirty: true }
    );
  };

  const handleClose = () => {
    if (isSubmitting) return;
    reset();
    setVisibleMap({});
    setServerError("");
    onClose();
  };

  const onSubmit = async (values) => {
    setServerError("");
    try {
      const res = await fetch("/api/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setServerError(json?.error?.message || "Unable to save credential.");
        return;
      }

      toast({
        title: "Credential encrypted & saved",
        description: `${json.data.credential.platformName} — ${json.data.credential.credentialName}`,
      });
      reset();
      setVisibleMap({});
      onCreated(json.data.credential);
      onClose();
    } catch {
      setServerError("Network error while saving credential.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs"
        onClick={handleClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-cred-title"
        className="relative z-10 max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 id="add-cred-title" className="text-lg font-semibold tracking-tight">
              Add API Key or Credential
            </h2>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              <Lock className="h-3.5 w-3.5 text-emerald-500" />
              Sensitive fields are encrypted on the server with AES-256-GCM & AWS KMS.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {serverError ? (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{serverError}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-5" noValidate>
          <div>
            <label
              htmlFor="platformName"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Platform Name <span className="text-rose-500">*</span>
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {PLATFORM_PRESETS.slice(0, 8).map((p) => (
                <button
                  key={p.slug}
                  type="button"
                  onClick={() => setValue("platformName", p.name, { shouldValidate: true })}
                  className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-700 transition hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-600"
                >
                  {p.name}
                </button>
              ))}
            </div>
            <input
              id="platformName"
              type="text"
              placeholder="e.g. OpenAI, Stripe, AWS, or custom platform"
              {...register("platformName")}
              className="mt-2 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
            />
            {errors.platformName ? (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                {errors.platformName.message}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="credentialName"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Credential Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="credentialName"
                type="text"
                placeholder="e.g. Production API Key"
                {...register("credentialName")}
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
              />
              {errors.credentialName ? (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {errors.credentialName.message}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="credentialType"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Credential Type
              </label>
              <select
                id="credentialType"
                {...register("credentialType")}
                onChange={(e) => {
                  const val = e.target.value;
                  setValue("credentialType", val);
                  if (val === "OAUTH_CLIENT" || val === "ACCESS_TOKEN") {
                    setValue("requireApiKey", false);
                    setShowOptionalSecrets(true);
                  } else if (val === "API_KEY") {
                    setValue("requireApiKey", true);
                  }
                }}
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
              >
                {CREDENTIAL_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/50 p-4 dark:border-zinc-800 dark:bg-zinc-900/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                Sensitive Credential Fields
              </span>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                <input
                  type="checkbox"
                  checked={!requireApiKey}
                  onChange={(e) => {
                    setValue("requireApiKey", !e.target.checked, { shouldValidate: true });
                    if (e.target.checked) setShowOptionalSecrets(true);
                  }}
                  className="h-3.5 w-3.5 rounded border-zinc-300 dark:border-zinc-700"
                />
                Save without an API Key (e.g. OAuth / Token only)
              </label>
            </div>

            <SecretInput
              id="apiKey"
              label="API Key"
              required={requireApiKey}
              placeholder="sk-..."
              registerProps={register("apiKey")}
              error={errors.apiKey?.message}
              visible={Boolean(visibleMap.apiKey)}
              onToggleVisible={() => toggleVisibility("apiKey")}
            />

            <button
              type="button"
              onClick={() => setShowOptionalSecrets((prev) => !prev)}
              className="text-xs font-medium text-zinc-600 underline-offset-2 hover:text-zinc-900 hover:underline dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              {showOptionalSecrets
                ? "Hide optional secret fields"
                : "+ Add Client ID, Client Secret, Access/Refresh Tokens, or Additional Secret"}
            </button>

            {showOptionalSecrets ? (
              <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                <SecretInput
                  id="clientId"
                  label="Client ID"
                  placeholder="Optional client identifier"
                  registerProps={register("clientId")}
                  error={errors.clientId?.message}
                  visible={Boolean(visibleMap.clientId)}
                  onToggleVisible={() => toggleVisibility("clientId")}
                />
                <SecretInput
                  id="clientSecret"
                  label="Client Secret"
                  placeholder="Optional client secret"
                  registerProps={register("clientSecret")}
                  error={errors.clientSecret?.message}
                  visible={Boolean(visibleMap.clientSecret)}
                  onToggleVisible={() => toggleVisibility("clientSecret")}
                />
                <SecretInput
                  id="accessToken"
                  label="Access Token"
                  placeholder="Optional bearer / access token"
                  registerProps={register("accessToken")}
                  error={errors.accessToken?.message}
                  visible={Boolean(visibleMap.accessToken)}
                  onToggleVisible={() => toggleVisibility("accessToken")}
                />
                <SecretInput
                  id="refreshToken"
                  label="Refresh Token"
                  placeholder="Optional refresh token"
                  registerProps={register("refreshToken")}
                  error={errors.refreshToken?.message}
                  visible={Boolean(visibleMap.refreshToken)}
                  onToggleVisible={() => toggleVisibility("refreshToken")}
                />
                <div className="sm:col-span-2">
                  <SecretInput
                    id="additionalSecret"
                    label="Additional Secret"
                    placeholder="Webhook signing secret, private key snippet, etc."
                    registerProps={register("additionalSecret")}
                    error={errors.additionalSecret?.message}
                    visible={Boolean(visibleMap.additionalSecret)}
                    onToggleVisible={() => toggleVisibility("additionalSecret")}
                  />
                </div>
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="expiresAt"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Expiration Date (Optional)
              </label>
              <input
                id="expiresAt"
                type="date"
                {...register("expiresAt")}
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
              />
            </div>
            <div className="flex items-end pb-1">
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={isFavorite}
                  onChange={(e) => setValue("isFavorite", e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-zinc-300"
                />
                <Star className={`h-3.5 w-3.5 ${isFavorite ? "fill-amber-500 text-amber-500" : ""}`} />
                Mark as favorite
              </label>
            </div>
          </div>

          <div>
            <label
              htmlFor="description"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Description (Optional)
            </label>
            <textarea
              id="description"
              rows={2}
              placeholder="Environment notes, service scopes, or rotation reminder..."
              {...register("description")}
              className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Tags (Optional)
            </label>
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
                placeholder="Add a tag and press Enter"
                className="h-9 flex-1 rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
              />
              <button
                type="button"
                onClick={() => addTag(tagInput)}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SUGGESTED_TAGS.filter((t) => !currentTags.includes(t)).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => addTag(t)}
                  className="rounded-md border border-dashed border-zinc-300 px-2 py-0.5 text-[11px] text-zinc-500 hover:border-zinc-500 hover:text-zinc-800 dark:border-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-200"
                >
                  + {t}
                </button>
              ))}
            </div>
            {currentTags.length > 0 ? (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {currentTags.map((tag) => (
                  <TagPill key={tag} name={tag} onRemove={() => removeTag(tag)} />
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              {isSubmitting ? "Encrypting & Saving..." : "Save Credential"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
