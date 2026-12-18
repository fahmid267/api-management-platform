import { Suspense } from "react";
import { CredentialsWorkspace } from "@/components/credentials/CredentialsWorkspace";
import { CredentialsSkeleton } from "@/components/ui/LoadingSkeletons";

export default function FavoritesPage() {
  return (
    <Suspense fallback={<CredentialsSkeleton />}>
      <CredentialsWorkspace
        showStats={false}
        defaultFavorites={true}
        defaultViewMode="cards"
      />
    </Suspense>
  );
}
