"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { useConvexAuth } from "convex/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { captureAnalyticsEvent } from "@/lib/analytics/client";

export default function AuthPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signIn } = useAuthActions();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const redirectTo = searchParams?.get("redirectTo") || "/dashboard";

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.push(redirectTo);
    }
  }, [isAuthenticated, isLoading, redirectTo, router]);

  async function handleGitHubSignIn() {
    setError(null);
    setIsSubmitting(true);
    captureAnalyticsEvent("signup_started", {
      source_surface: "auth",
      provider: "github",
    });

    try {
      await signIn("github", { redirectTo });
    } catch {
      captureAnalyticsEvent("signup_failed", {
        source_surface: "auth",
        provider: "github",
      });
      setError("We couldn't start GitHub sign-in. Please try again.");
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-6">
      <div className="max-w-md w-full">
        {/* Metadata strip above card */}
        <div className="flex items-center justify-between text-meta mb-6">
          <Link href="/" className="flex items-center gap-2.5 hover:text-ink transition-colors">
            <span aria-hidden="true" className="relative inline-block h-3 w-3 bg-signal">
              <span className="absolute inset-[2px] bg-paper" />
            </span>
            <span>my-site.io</span>
          </Link>
          <span>§ Sign in</span>
        </div>

        <div className="border border-rule bg-surface p-8">
          <h1 className="display-section text-[36px] leading-none mb-2">
            Sign in.
          </h1>
          <p className="text-graphite-strong text-[15px] leading-relaxed mb-8 max-w-sm">
            Continue with GitHub to access your dashboard, claim workspaces, and manage API keys.
          </p>

          <button
            type="button"
            onClick={() => void handleGitHubSignIn()}
            disabled={isSubmitting || isLoading}
            className="w-full flex items-center justify-center gap-3 bg-signal text-signal-ink py-3.5 px-4 text-sm font-semibold hover:bg-signal/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <svg
              aria-hidden="true"
              className="w-5 h-5"
              fill="currentColor"
              viewBox="0 0 24 24"
            >
              <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 008 10.94c.58.1.79-.25.79-.56v-2.16c-3.25.71-3.94-1.57-3.94-1.57-.53-1.35-1.3-1.7-1.3-1.7-1.07-.73.08-.72.08-.72 1.18.08 1.8 1.22 1.8 1.22 1.05 1.8 2.76 1.28 3.43.98.1-.77.41-1.28.74-1.58-2.6-.3-5.33-1.3-5.33-5.8 0-1.28.46-2.32 1.2-3.14-.12-.3-.52-1.52.12-3.16 0 0 .98-.31 3.2 1.2a11.1 11.1 0 015.83 0c2.2-1.51 3.18-1.2 3.18-1.2.65 1.64.25 2.86.13 3.16.75.82 1.2 1.86 1.2 3.14 0 4.5-2.73 5.5-5.34 5.79.42.36.8 1.08.8 2.18v3.24c0 .31.2.67.8.56A11.5 11.5 0 0023.5 12C23.5 5.65 18.35.5 12 .5z" />
            </svg>
            {isSubmitting ? "Redirecting…" : "Continue with GitHub"}
            <span aria-hidden="true">→</span>
          </button>

          {error && (
            <div
              role="alert"
              className="mt-5 border-l-[3px] border-error bg-error/10 px-4 py-3 text-sm text-ink"
            >
              <span className="text-meta text-error mr-2">Error</span>
              {error}
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-meta">
          No account? <span className="text-ink">Sign-in creates one.</span>
        </p>
      </div>
    </main>
  );
}
