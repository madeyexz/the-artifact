"use client";

import { useMutation, useConvexAuth } from "convex/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/convex/_generated/api";

export default function ClaimPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const ensureCurrentUser = useMutation(api.users.ensureCurrentUser);
  const claimWorkspace = useMutation(api.workspaces.claimWorkspace);
  const [error, setError] = useState<string | null>(null);
  const [isClaiming, setIsClaiming] = useState(false);

  const workspaceId = searchParams.get("workspaceId");
  const claimToken = searchParams.get("token");

  useEffect(() => {
    if (isLoading) {
      return;
    }

    if (!workspaceId || !claimToken) {
      setError("This claim link is missing required parameters.");
      return;
    }

    if (!isAuthenticated) {
      router.replace(
        `/auth?redirectTo=${encodeURIComponent(
          `/claim?workspaceId=${encodeURIComponent(workspaceId)}&token=${encodeURIComponent(claimToken)}`,
        )}`,
      );
      return;
    }

    if (isClaiming) {
      return;
    }

    setIsClaiming(true);
    void (async () => {
      try {
        await ensureCurrentUser({});
        await claimWorkspace({ workspaceId, claimToken });
        router.replace("/dashboard?claimed=1");
      } catch (claimError) {
        const message =
          claimError instanceof Error
            ? claimError.message
            : "We couldn't claim this workspace.";
        setError(message);
        setIsClaiming(false);
      }
    })();
  }, [
    claimToken,
    claimWorkspace,
    ensureCurrentUser,
    isAuthenticated,
    isClaiming,
    isLoading,
    router,
    workspaceId,
  ]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50 px-6">
      <div className="max-w-md w-full bg-white rounded-lg border border-gray-200 shadow-sm p-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-3">
          Claim workspace
        </h1>
        {!error ? (
          <p className="text-gray-600">
            {isAuthenticated
              ? "Finalizing workspace claim..."
              : "Redirecting you to GitHub sign-in..."}
          </p>
        ) : (
          <p className="text-red-600">{error}</p>
        )}
      </div>
    </main>
  );
}
