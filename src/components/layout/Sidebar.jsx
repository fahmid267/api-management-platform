"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

import {
  Clock,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Settings,
  Shield,
  Star,
  X,
} from "lucide-react";

const NAV_ITEMS = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    exact: true,
  },
  { href: "/dashboard/credentials", label: "All Credentials", icon: KeyRound },
  { href: "/dashboard/favorites", label: "Favorites", icon: Star },
  { href: "/dashboard/recent", label: "Recently Updated", icon: Clock },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

export function Sidebar({
  user,
  onLogout,
  loggingOut,
  mobileOpen,
  onCloseMobile,
}) {
  const pathname = usePathname();

  const navContent = (
    <div className="flex h-full flex-col justify-between bg-white px-3 py-4 dark:bg-zinc-950">
      <div>
        <div className="flex items-center justify-between px-2 pb-4">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">
              {/* <Shield className="h-3.5 w-3.5" /> */}
              <KeyRound className="h-3.5 w-3.5" />
            </span>
            <span className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              Keynest
            </span>
          </Link>
          {onCloseMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 lg:hidden dark:hover:bg-zinc-900"
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        <nav className="mt-2 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onCloseMobile}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition",
                  active
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
        <div className="mb-2 px-2.5">
          <p className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
            {user?.name || "Developer"}
          </p>
          <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            {user?.email}
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          disabled={loggingOut}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-rose-600 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-rose-400"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>{loggingOut ? "Signing out..." : "Logout"}</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-60 shrink-0 border-r border-zinc-200 lg:block dark:border-zinc-800">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 w-64 border-r border-zinc-200 dark:border-zinc-800">
            {navContent}
          </div>
        </div>
      ) : null}
    </>
  );
}
