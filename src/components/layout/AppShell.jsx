"use client";

import { createContext, useContext, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopNav } from "@/components/layout/TopNav";
import { useToast } from "@/components/providers/ToastProvider";

const ShellContext = createContext({
  openAddModal: () => {},
  registerAddHandler: () => () => {},
});

export function useDashboardShell() {
  return useContext(ShellContext);
}

const ROUTE_META = {
  "/dashboard": {
    title: "Dashboard",
    subtitle: "Centralized overview of your encrypted API keys and credentials",
  },
  "/dashboard/credentials": {
    title: "All Credentials",
    subtitle: "Browse, search, filter, and manage all stored credentials",
  },
  "/dashboard/favorites": {
    title: "Favorites",
    subtitle: "Quick access to your starred credentials",
  },
  "/dashboard/recent": {
    title: "Recently Updated",
    subtitle: "Credentials created or modified within the last 7 days",
  },
  "/dashboard/settings": {
    title: "Settings",
    subtitle: "Account profile, active sessions, and security audit history",
  },
};

export function AppShell({ user, children }) {
  const pathname = usePathname();
  const router = useRouter();
  const { toast } = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [addHandler, setAddHandler] = useState(null);

  const meta = ROUTE_META[pathname] || ROUTE_META["/dashboard"];

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } catch {
      toast({
        title: "Sign out failed",
        description: "Please try again.",
        variant: "error",
      });
      setLoggingOut(false);
    }
  };

  const registerAddHandler = (fn) => {
    setAddHandler(() => fn);
    return () => setAddHandler(null);
  };

  const openAddModal = () => {
    if (addHandler) {
      addHandler();
    } else {
      router.push("/dashboard?add=1");
    }
  };

  return (
    <ShellContext.Provider value={{ openAddModal, registerAddHandler }}>
      <div className="flex min-h-screen bg-background text-foreground">
        <Sidebar
          user={user}
          onLogout={handleLogout}
          loggingOut={loggingOut}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopNav
            title={meta.title}
            subtitle={meta.subtitle}
            onOpenMobileMenu={() => setMobileOpen(true)}
            onAddCredential={openAddModal}
            showAddButton={pathname !== "/dashboard/settings"}
          />
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">{children}</main>
        </div>
      </div>
    </ShellContext.Provider>
  );
}
