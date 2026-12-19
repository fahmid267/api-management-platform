import Link from "next/link";
import { KeyRound, ShieldCheck } from "lucide-react";

export default function AuthLayout({ children }) {
  return (
    <div className="flex min-h-screen flex-col justify-between bg-background px-4 py-8 sm:px-6">
      <div className="mx-auto flex w-full max-w-md items-center justify-between">
        <Link href="/" className="flex items-center gap-2 text-sm font-semibold tracking-tight">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">
            <KeyRound className="h-3.5 w-3.5" />
          </span>
          <span>Keynest</span>
        </Link>
        <span className="inline-flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
          Encrypted Vault
        </span>
      </div>

      <main className="mx-auto my-8 w-full max-w-md">{children}</main>

      <footer className="mx-auto w-full max-w-md text-center text-xs text-zinc-500 dark:text-zinc-500">
        Protected by Argon2id, HttpOnly sessions, and AES-256-GCM envelope encryption.
      </footer>
    </div>
  );
}
