"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { CalendarClock, Pencil, ShieldCheck, X } from "lucide-react";
import { SECRET_FIELD_LABELS } from "@/lib/platforms";
import { PlatformBadge } from "@/components/ui/PlatformBadge";
import { RevealableField } from "@/components/ui/RevealableField";
import { TagPill } from "@/components/ui/TagPill";
import { useToast } from "@/components/providers/ToastProvider";

const ORDERED_FIELDS = [
  "apiKey",
  "clientId",
  "clientSecret",
  "accessToken",
  "refreshToken",
  "additionalSecret",
];

function ViewCredentialContent({ credential, onClose, onEdit }) {
  const { toast } = useToast();
  const [revealedMap, setRevealedMap] = useState({});
  const [revealingField, setRevealingField] = useState("");
  const [copyingField, setCopyingField] = useState("");
  const [copiedField, setCopiedField] = useState("");

  const presentSet = new Set(credential.presentFields || []);

  const handleToggleReveal = async (fieldName) => {
    if (typeof revealedMap[fieldName] === "string") {
      setRevealedMap((prev) => {
        const next = { ...prev };
        delete next[fieldName];
        return next;
      });
      return;
    }

    setRevealingField(fieldName);
    try {
      const res = await fetch(`/api/credentials/${credential.id}/reveal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fieldName, intent: "reveal" }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        toast({
          title: "Unable to reveal field",
          description: json?.error?.message || "Decryption failed.",
          variant: "error",
        });
        return;
      }
      setRevealedMap((prev) => ({
        ...prev,
        [fieldName]: json.data.value,
      }));
    } catch {
      toast({
        title: "Network error",
        description: "Could not decrypt credential field.",
        variant: "error",
      });
    } finally {
      setRevealingField("");
    }
  };

  const handleCopyField = async (fieldName) => {
    setCopyingField(fieldName);
    try {
      let secret = revealedMap[fieldName];
      if (typeof secret !== "string") {
        const res = await fetch(`/api/credentials/${credential.id}/reveal`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fieldName, intent: "copy" }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          toast({
            title: "Unable to copy field",
            description: json?.error?.message || "Decryption failed.",
            variant: "error",
          });
          return;
        }
        secret = json.data.value;
      }

      await navigator.clipboard.writeText(secret);
      setCopiedField(fieldName);
      toast({
        title: `${SECRET_FIELD_LABELS[fieldName]} copied`,
        description: "Value copied to clipboard.",
      });
      setTimeout(() => {
        setCopiedField((prev) => (prev === fieldName ? "" : prev));
      }, 2000);
    } catch {
      toast({
        title: "Clipboard error",
        description: "Unable to write secret to clipboard.",
        variant: "error",
      });
    } finally {
      setCopyingField("");
    }
  };

  const handleClose = () => {
    setRevealedMap({});
    onClose();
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
        aria-labelledby="view-cred-title"
        className="relative z-10 max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <PlatformBadge
              platformName={credential.platformName}
              platformSlug={credential.platformSlug}
              size="lg"
            />
            <div>
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {credential.platformName}
              </p>
              <h2
                id="view-cred-title"
                className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100"
              >
                {credential.credentialName}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-900 dark:hover:text-zinc-200"
            aria-label="Close credential details"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>
            Each field is decrypted individually on the server via AWS KMS and cleared from memory
            when you close this dialog.
          </span>
        </div>

        <div className="mt-5 space-y-2.5">
          {ORDERED_FIELDS.map((fieldName) => (
            <RevealableField
              key={fieldName}
              label={SECRET_FIELD_LABELS[fieldName]}
              isProvided={presentSet.has(fieldName)}
              revealedValue={revealedMap[fieldName]}
              isRevealing={revealingField === fieldName}
              isCopying={copyingField === fieldName}
              copied={copiedField === fieldName}
              maskedPlaceholder={
                fieldName === "apiKey" && credential.maskedPreview
                  ? credential.maskedPreview
                  : "••••••••••••••••••••"
              }
              onToggleReveal={() => handleToggleReveal(fieldName)}
              onCopy={() => handleCopyField(fieldName)}
            />
          ))}
        </div>

        {credential.description ? (
          <div className="mt-5">
            <h3 className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Description</h3>
            <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-700 dark:text-zinc-300">
              {credential.description}
            </p>
          </div>
        ) : null}

        {credential.tags?.length > 0 ? (
          <div className="mt-4">
            <h3 className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Tags</h3>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {credential.tags.map((tag) => (
                <TagPill key={tag.id} name={tag.name} />
              ))}
            </div>
          </div>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-4 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            <span>Created {new Date(credential.createdAt).toLocaleString()}</span>
            {credential.expiresAt ? (
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="h-3.5 w-3.5" />
                Expires {new Date(credential.expiresAt).toLocaleDateString()}
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                handleClose();
                onEdit(credential);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ViewCredentialModal({ credential, open, onClose, onEdit }) {
  const pathname = usePathname();
  if (!open || !credential) return null;

  return (
    <ViewCredentialContent
      key={`${credential.id}-${pathname}`}
      credential={credential}
      onClose={onClose}
      onEdit={onEdit}
    />
  );
}
