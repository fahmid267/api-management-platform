"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, Clock, Loader2, RefreshCw } from "lucide-react";
import { verifyEmailSchema } from "@/lib/validation";

function VerifyEmailForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get("email") || "";
  const initialExpiresAt = searchParams.get("expiresAt");

  const [expiresAtMs, setExpiresAtMs] = useState(() => {
    if (initialExpiresAt) {
      const t = Date.parse(initialExpiresAt);
      if (!Number.isNaN(t)) return t;
    }
    return Date.now() + 10 * 60 * 1000;
  });

  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, Math.floor((expiresAtMs - Date.now()) / 1000))
  );
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const [serverError, setServerError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsLeft(Math.max(0, Math.floor((expiresAtMs - Date.now()) / 1000)));
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [expiresAtMs]);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(verifyEmailSchema),
    defaultValues: {
      email: initialEmail,
      code: "",
    },
  });

  const formatCountdown = (totalSeconds) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const onSubmit = async (values) => {
    setServerError("");
    setStatusMessage("");
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setServerError(json?.error?.message || "Verification failed.");
        return;
      }
      router.push("/login?verified=1");
    } catch {
      setServerError("Network error while verifying your email.");
    }
  };

  const handleResend = async () => {
    const email = getValues("email")?.trim();
    if (!email) {
      setServerError("Enter your registered email address before resending the code.");
      return;
    }
    setServerError("");
    setStatusMessage("");
    setResending(true);
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setServerError(json?.error?.message || "Unable to resend verification code.");
        return;
      }
      if (json.data?.expiresAt) {
        const nextExpiry = Date.parse(json.data.expiresAt);
        if (!Number.isNaN(nextExpiry)) {
          setExpiresAtMs(nextExpiry);
          setSecondsLeft(Math.max(0, Math.floor((nextExpiry - Date.now()) / 1000)));
        }
      }
      setResendCooldown(60);
      setStatusMessage("A new 6-digit verification code has been sent if your account is unverified.");
    } catch {
      setServerError("Network error while resending verification code.");
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-xs sm:p-8 dark:border-zinc-800 dark:bg-zinc-950">
      <h1 className="text-xl font-semibold tracking-tight">Verify your email</h1>
      <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
        Enter the single-use 6-digit verification code sent to your inbox.
      </p>

      <div className="mt-4 flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900">
        <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
          <Clock className="h-3.5 w-3.5" />
          Code expires in
        </span>
        <span
          className={`font-mono font-semibold tabular-nums ${
            secondsLeft === 0 ? "text-rose-600 dark:text-rose-400" : "text-zinc-900 dark:text-zinc-100"
          }`}
        >
          {secondsLeft === 0 ? "Expired" : formatCountdown(secondsLeft)}
        </span>
      </div>

      {statusMessage ? (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      ) : null}

      {serverError ? (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4" noValidate>
        <div>
          <label htmlFor="email" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Email address
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="developer@company.com"
            {...register("email")}
            className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
          />
          {errors.email ? (
            <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.email.message}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="code" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            6-digit verification code
          </label>
          <input
            id="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            {...register("code")}
            className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-center font-mono text-lg font-semibold tracking-[0.4em] outline-none transition focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
          />
          {errors.code ? (
            <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.code.message}</p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {isSubmitting ? "Verifying..." : "Verify"}
        </button>
      </form>

      <div className="mt-5 flex items-center justify-between border-t border-zinc-200 pt-4 text-xs dark:border-zinc-800">
        <button
          type="button"
          onClick={handleResend}
          disabled={resending || resendCooldown > 0}
          className="inline-flex items-center gap-1.5 font-medium text-zinc-700 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-50 dark:text-zinc-300 dark:hover:text-zinc-100"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`} />
          {resendCooldown > 0 ? `Resend code (${resendCooldown}s)` : "Resend code"}
        </button>
        <Link href="/login" className="text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100">
          Back to sign in
        </Link>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="h-96 animate-pulse rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950" />
      }
    >
      <VerifyEmailForm />
    </Suspense>
  );
}
