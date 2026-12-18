import { Suspense } from "react";
import { CredentialsWorkspace } from "@/components/credentials/CredentialsWorkspace";
import { CredentialsSkeleton } from "@/components/ui/LoadingSkeletons";

export default function AllCredentialsPage() {
  return (
    <Suspense fallback={<CredentialsSkeleton viewMode="table" />}>
      <CredentialsWorkspace showStats={false} defaultViewMode="table" />
    </Suspense>
  );
}
