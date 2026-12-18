import { Suspense } from "react";
import { CredentialsWorkspace } from "@/components/credentials/CredentialsWorkspace";
import { CredentialsSkeleton, StatsSkeleton } from "@/components/ui/LoadingSkeletons";

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <StatsSkeleton />
          <CredentialsSkeleton />
        </div>
      }
    >
      <CredentialsWorkspace showStats={true} defaultViewMode="cards" />
    </Suspense>
  );
}
