import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, KeyRound, Lock, ShieldCheck, Terminal, CheckCircle2 } from "lucide-react";
import { getCurrentSession } from "@/server/auth/session";

export default async function HomePage() {
  const session = await getCurrentSession();
  if (session) {
    redirect("/dashboard");
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-zinc-200/80 bg-white/80 backdrop-blur dark:border-zinc-800/80 dark:bg-zinc-950/80">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">
              <KeyRound className="h-4 w-4" />
            </span>
            <span className="text-sm font-semibold tracking-tight">Keynest</span>
          </Link>
          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-zinc-600 transition hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              Get started
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            Envelope Encryption + AES-256-GCM
          </div>
          <h1 className="mt-6 text-4xl font-semibold tracking-tight text-zinc-900 sm:text-5xl dark:text-zinc-50">
            One secure vault for every API key, secret, and token.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-zinc-600 sm:text-lg dark:text-zinc-400">
            Stop jumping between OpenAI, Anthropic, AWS, Stripe, Firebase, and GitHub consoles.
            Centralize your application credentials with per-record 256-bit data keys, strict
            server-side authorization, and full audit trails.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/register"
              className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              Create secure account
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-5 py-2.5 text-sm font-medium text-zinc-900 transition hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              Sign in to vault
            </Link>
          </div>
        </div>

        <div className="mt-16 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
            <Lock className="h-5 w-5 text-zinc-900 dark:text-zinc-100" />
            <h2 className="mt-4 text-sm font-semibold">Envelope Encryption at Rest</h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Every credential generates a unique 256-bit DEK wrapped by a server-side master key, with field-level
              AES-256-GCM authenticated encryption bound to user and record context.
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
            <Terminal className="h-5 w-5 text-zinc-900 dark:text-zinc-100" />
            <h2 className="mt-4 text-sm font-semibold">On-Demand Single-Field Reveal</h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Dashboard queries return masked metadata only. Individual secrets decrypt on the
              server only when explicitly revealed or copied, and clear immediately on navigation.
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
            <CheckCircle2 className="h-5 w-5 text-zinc-900 dark:text-zinc-100" />
            <h2 className="mt-4 text-sm font-semibold">Verified Sessions & Audit Trail</h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Argon2id password hashing, 6-digit email verification via Resend, HttpOnly sessions,
              and immutable audit logs for logins, reveals, edits, and deletions.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
