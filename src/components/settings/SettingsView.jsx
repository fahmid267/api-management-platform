"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/providers/ToastProvider";
import { SECRET_FIELD_LABELS } from "@/lib/platforms";

import {
  AlertTriangle,
  Bell,
  Clock,
  KeyRound,
  Laptop,
  Loader2,
  Lock,
  LogOut,
  Shield,
  Trash2,
} from "lucide-react";

const AUDIT_ACTION_LABELS = {
  EMAIL_VERIFIED: "Email verified",
  LOGIN_SUCCESS: "Login successful",
  LOGIN_FAILED: "Login failed",
  LOGOUT: "Logged out",
  SESSION_REVOKED: "Session revoked",
  ALL_SESSIONS_REVOKED: "All sessions revoked",
  PASSWORD_CHANGED: "Password changed",
  PASSWORD_RESET: "Password reset",
  CREDENTIAL_CREATED: "Credential created",
  CREDENTIAL_UPDATED: "Credential updated",
  CREDENTIAL_DELETED: "Credential deleted",
  CREDENTIAL_REVEALED: "Credential revealed",
  CREDENTIAL_COPIED: "Credential copied",
  ACCOUNT_UPDATED: "Account updated",
  ACCOUNT_DELETED: "Account deleted",
};

function formatAuditAction(action) {
  const baseLabel = AUDIT_ACTION_LABELS[action];
  if (!baseLabel) {
    return String(action || "Activity")
      .toLowerCase()
      .split("_")
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  }
  return baseLabel;
}

function getCredentialFieldLabel(metadata = {}) {
  if (typeof metadata.fieldName === "string" && metadata.fieldName !== "[REDACTED]") {
    return SECRET_FIELD_LABELS[metadata.fieldName] || null;
  }

  if (Array.isArray(metadata.presentFields)) {
    const labels = metadata.presentFields
      .map((fieldName) => SECRET_FIELD_LABELS[fieldName])
      .filter(Boolean);
    if (labels.length > 0) return [...new Set(labels)].join(", ");
  }

  if (Array.isArray(metadata.changedSecrets)) {
    const labels = metadata.changedSecrets
      .map((entry) => String(entry).split(":")[0])
      .map((fieldName) => SECRET_FIELD_LABELS[fieldName])
      .filter(Boolean);
    if (labels.length > 0) return [...new Set(labels)].join(", ");
  }

  return null;
}

export function SettingsView() {
  const router = useRouter();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState(null);
  const [sessions, setSessions] = useState([]);

  const [name, setName] = useState("");
  const [securityNotifications, setSecurityNotifications] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const [revokingId, setRevokingId] = useState("");

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const [acctRes, sessRes] = await Promise.all([
        fetch("/api/account", { cache: "no-store" }),
        fetch("/api/account/sessions", { cache: "no-store" }),
      ]);
      const acctJson = await acctRes.json();
      const sessJson = await sessRes.json();

      if (acctRes.ok && acctJson.ok) {
        setOverview(acctJson.data);
        setName(acctJson.data.user.name || "");
        setSecurityNotifications(Boolean(acctJson.data.user.securityNotifications));
      }
      if (sessRes.ok && sessJson.ok) {
        setSessions(sessJson.data.sessions || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/account", { cache: "no-store" }),
      fetch("/api/account/sessions", { cache: "no-store" }),
    ])
      .then(async ([acctRes, sessRes]) => {
        const acctJson = await acctRes.json();
        const sessJson = await sessRes.json();
        if (!active) return;

        if (acctRes.ok && acctJson.ok) {
          setOverview(acctJson.data);
          setName(acctJson.data.user.name || "");
          setSecurityNotifications(Boolean(acctJson.data.user.securityNotifications));
        }
        if (sessRes.ok && sessJson.ok) {
          setSessions(sessJson.data.sessions || []);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim() || null,
          securityNotifications,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        toast({
          title: "Update failed",
          description: json?.error?.message || "Unable to save settings.",
          variant: "error",
        });
        return;
      }
      toast({ title: "Account settings updated" });
      loadSettings();
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmNewPassword) {
      toast({
        title: "Passwords do not match",
        variant: "error",
      });
      return;
    }

    setSavingPassword(true);
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmNewPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        toast({
          title: "Password change failed",
          description: json?.error?.message || "Check your current password and requirements.",
          variant: "error",
        });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      toast({
        title: "Password updated",
        description: "All other active sessions were revoked.",
      });
      loadSettings();
    } finally {
      setSavingPassword(false);
    }
  };

  const handleRevokeSession = async (targetId) => {
    setRevokingId(targetId);
    try {
      const res = await fetch(`/api/account/sessions/${targetId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        toast({
          title: "Session revocation failed",
          description: json?.error?.message || "Unable to revoke session.",
          variant: "error",
        });
        return;
      }
      if (json.data?.signedOutCurrent) {
        router.push("/login");
        router.refresh();
        return;
      }
      toast({
        title: targetId === "other" ? "Signed out of all other devices" : "Session revoked",
      });
      loadSettings();
    } finally {
      setRevokingId("");
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    setDeletingAccount(true);
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password: deletePassword,
          confirmation: deleteConfirmation,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        toast({
          title: "Account deletion failed",
          description: json?.error?.message || "Verification failed.",
          variant: "error",
        });
        return;
      }
      router.push("/register");
      router.refresh();
    } finally {
      setDeletingAccount(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-40 animate-pulse rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
          />
        ))}
      </div>
    );
  }

  const user = overview?.user;
  const loginHistory = overview?.loginHistory || [];
  const credentialHistory = overview?.credentialHistory || [];

  return (
    <div className="space-y-6">
      {/* Account Settings */}
      <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
        <h2 className="text-base font-semibold">Account Settings</h2>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Manage your profile identity and email notification preferences.
        </p>

        <form onSubmit={handleSaveProfile} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Display Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name or team handle"
              maxLength={80}
              className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Registered Email Address
            </label>
            <input
              type="email"
              value={user?.email || ""}
              disabled
              className="mt-1.5 w-full cursor-not-allowed rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
              <div className="flex items-center gap-3">
                <Bell className="h-4 w-4 text-zinc-500" />
                <div>
                  <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                    Security notifications
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Receive email alerts via Resend for new sign-ins and password changes.
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={securityNotifications}
                onChange={(e) => setSecurityNotifications(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300"
              />
            </label>
          </div>

          <div className="sm:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              {savingProfile ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Save Profile
            </button>
          </div>
        </form>
      </section>

      {/* Change Password */}
      <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-zinc-500" />
          <h2 className="text-base font-semibold">Change Password</h2>
        </div>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Changing your password revokes all other active sessions.
        </p>

        <form onSubmit={handleChangePassword} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Current Password
            </label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              New Password
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Confirm New Password
            </label>
            <input
              type="password"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              required
              className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
            />
          </div>

          <div className="sm:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={savingPassword}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-900 hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              {savingPassword ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Update Password
            </button>
          </div>
        </form>
      </section>

      {/* Active Sessions */}
      <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Active Sessions</h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Devices currently signed into your vault.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleRevokeSession("other")}
              disabled={revokingId === "other" || sessions.length <= 1}
              className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
            >
              Revoke other sessions
            </button>
            <button
              type="button"
              onClick={() => handleRevokeSession("all")}
              disabled={revokingId === "all"}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/5 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-500/10 disabled:opacity-50 dark:text-rose-400"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout from all devices
            </button>
          </div>
        </div>

        <div className="mt-4 divide-y divide-zinc-100 rounded-lg border border-zinc-200 dark:divide-zinc-900 dark:border-zinc-800">
          {sessions.map((sess) => (
            <div
              key={sess.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
            >
              <div className="flex items-start gap-3">
                <Laptop className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">
                      {sess.userAgent ? sess.userAgent.slice(0, 64) : "Unknown client"}
                    </span>
                    {sess.isCurrent ? (
                      <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        Current
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                    IP: {sess.ipAddress || "unknown"} · Last active{" "}
                    {new Date(sess.lastActiveAt).toLocaleString()}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleRevokeSession(sess.id)}
                disabled={revokingId === sess.id}
                className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                {sess.isCurrent ? "Sign out" : "Revoke"}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Audit Histories */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-zinc-500" />
            <h2 className="text-base font-semibold">Login & Session History</h2>
          </div>
          <div className="mt-4 max-h-72 space-y-2 overflow-y-auto">
            {loginHistory.length === 0 ? (
              <p className="text-xs text-zinc-500">No login events recorded yet.</p>
            ) : (
              loginHistory.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-lg border border-zinc-100 px-3 py-2 text-xs dark:border-zinc-900"
                >
                  <div>
                    <span className="font-medium text-zinc-800 dark:text-zinc-200">
                      {formatAuditAction(item.action)}
                    </span>
                    <p className="text-[11px] text-zinc-500">
                      {item.userAgent ? item.userAgent.slice(0, 64) : "Unknown device"}
                    </p>
                  </div>
                  <span className="text-[11px] tabular-nums text-zinc-400">
                    {new Date(item.createdAt).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-zinc-500" />
            <h2 className="text-base font-semibold">Credential Access History</h2>
          </div>
          <div className="mt-4 max-h-72 space-y-2 overflow-y-auto">
            {credentialHistory.length === 0 ? (
              <p className="text-xs text-zinc-500">No credential access events recorded yet.</p>
            ) : (
              credentialHistory.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-lg border border-zinc-100 px-3 py-2 text-xs dark:border-zinc-900"
                >
                  <div>
                    <span className="font-medium text-zinc-800 dark:text-zinc-200">
                      {formatAuditAction(item.action)}
                    </span>
                    <p className="text-[11px] text-zinc-500">
                      {item.metadata?.platformName
                        ? `${item.metadata.platformName} — ${item.metadata.credentialName || ""}`
                        : "Credential event"}
                      {getCredentialFieldLabel(item.metadata)
                        ? ` · ${getCredentialFieldLabel(item.metadata)}`
                        : ""}
                    </p>
                  </div>
                  <span className="text-[11px] tabular-nums text-zinc-400">
                    {new Date(item.createdAt).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Security Architecture & Future Roadmap (honestly labeled) */}
      {/* <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-emerald-500" />
          <h2 className="text-base font-semibold">Security Architecture & Upcoming Capabilities</h2>
        </div>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Current server-side envelope encryption is active. The capabilities below are on the
          security roadmap and not yet active on accounts:
        </p>
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            "Two-factor authentication (TOTP)",
            "WebAuthn Passkeys",
            "Single-use backup recovery codes",
            "User-controlled master vault password",
            "Zero-knowledge client-side encryption",
          ].map((feature) => (
            <div
              key={feature}
              className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900/50"
            >
              <span className="text-zinc-700 dark:text-zinc-300">{feature}</span>
              <span className="rounded border border-zinc-300 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                Planned
              </span>
            </div>
          ))}
        </div>
      </section> */}

      {/* Danger Zone */}
      <section className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-rose-700 dark:text-rose-400">
              <AlertTriangle className="h-4 w-4" />
              Delete Account
            </h2>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              Permanently deletes your account, sessions, tags, audit logs, and all encrypted
              credentials.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDeleteOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-rose-700"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Account
          </button>
        </div>

        {deleteOpen ? (
          <form
            onSubmit={handleDeleteAccount}
            className="mt-4 grid grid-cols-1 gap-3 border-t border-rose-500/20 pt-4 sm:grid-cols-3"
          >
            <input
              type="password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Confirm your password"
              required
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-900"
            />
            <input
              type="text"
              value={deleteConfirmation}
              onChange={(e) => setDeleteConfirmation(e.target.value)}
              placeholder='Type "DELETE" to confirm'
              required
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-900"
            />
            <button
              type="submit"
              disabled={deletingAccount || deleteConfirmation !== "DELETE"}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {deletingAccount ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Permanently Delete
            </button>
          </form>
        ) : null}
      </section>
    </div>
  );
}
