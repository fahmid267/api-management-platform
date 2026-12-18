import { Suspense } from "react";
import { CredentialsWorkspace } from "@/components/credentials/CredentialsWorkspace";
import { CredentialsSkeleton } from "@/components/ui/LoadingSkeletons";

export default function RecentlyUpdatedPage() {
  return (
    <Suspense fallback={<CredentialsSkeleton />}>
      <CredentialsWorkspace
        showStats={false}
        defaultRecent={true}
        defaultViewMode="table"
      />
    </Suspense>
  );
}
