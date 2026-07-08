"use client";

import { useMutation, useConvexAuth } from "convex/react";
import Link from "next/link";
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
    if (isLoading) return;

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

    if (isClaiming) return;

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
    <main className="min-h-screen flex items-center justify-center px-6">
      <div className="max-w-md w-full">
        <div className="flex items-center justify-between text-meta mb-6">
          <Link href="/" className="flex items-center gap-2.5 hover:text-ink transition-colors">
            <span aria-hidden="true" className="relative inline-block h-3 w-3 bg-signal">
              <span className="absolute inset-[2px] bg-paper" />
            </span>
            <span>The Artifact</span>
          </Link>
          <span>§ Claim workspace</span>
        </div>

        <div className="border border-rule bg-surface p-8">
          <h1 className="display-section text-[36px] leading-none mb-3">
            Claim workspace.
          </h1>
          {!error ? (
            <>
              <p className="text-graphite-strong text-[15px] leading-relaxed">
                {isAuthenticated
                  ? "Finalizing workspace claim…"
                  : "Redirecting you to GitHub sign-in…"}
              </p>
              <div className="mt-6 inline-flex items-center gap-2 text-meta">
                <span aria-hidden="true" className="inline-block h-1.5 w-1.5 bg-signal animate-blink" />
                <span>Working</span>
              </div>
            </>
          ) : (
            <div className="border-l-[3px] border-error bg-error/10 px-4 py-3 text-sm text-ink">
              <span className="text-meta text-error mr-2">Error</span>
              {error}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
