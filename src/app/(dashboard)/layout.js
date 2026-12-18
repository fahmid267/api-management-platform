import { redirect } from "next/navigation";
import { getCurrentSession } from "@/server/auth/session";
import { AppShell } from "@/components/layout/AppShell";

export default async function DashboardLayout({ children }) {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  return <AppShell user={session.user}>{children}</AppShell>;
}
