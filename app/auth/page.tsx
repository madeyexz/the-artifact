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
  const [submittingProvider, setSubmittingProvider] = useState<
    "github" | "google" | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const redirectTo = searchParams?.get("redirectTo") || "/dashboard";

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.push(redirectTo);
    }
  }, [isAuthenticated, isLoading, redirectTo, router]);

  async function handleSignIn(provider: "github" | "google") {
    setError(null);
    setSubmittingProvider(provider);
    captureAnalyticsEvent("signup_started", {
      source_surface: "auth",
      provider,
    });

    try {
      await signIn(provider, { redirectTo });
    } catch {
      captureAnalyticsEvent("signup_failed", {
        source_surface: "auth",
        provider,
      });
      const label = provider === "github" ? "GitHub" : "Google";
      setError(`We couldn't start ${label} sign-in. Please try again.`);
      setSubmittingProvider(null);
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
            <span>The Artifact</span>
          </Link>
          <span>§ Sign in</span>
        </div>

        <div className="border border-rule bg-surface p-8">
          <h1 className="display-section text-[36px] leading-none mb-2">
            Sign in.
          </h1>
          <p className="text-graphite-strong text-[15px] leading-relaxed mb-8 max-w-sm">
            Continue with GitHub or Google to access your dashboard, claim workspaces, and manage API keys.
          </p>

          <button
            type="button"
            onClick={() => void handleSignIn("github")}
            disabled={submittingProvider !== null || isLoading}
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
            {submittingProvider === "github" ? "Redirecting…" : "Continue with GitHub"}
            <span aria-hidden="true">→</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSignIn("google")}
            disabled={submittingProvider !== null || isLoading}
            className="mt-3 w-full flex items-center justify-center gap-3 border border-rule bg-paper text-ink py-3.5 px-4 text-sm font-semibold hover:bg-surface disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <svg
              aria-hidden="true"
              className="w-5 h-5"
              viewBox="0 0 24 24"
            >
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.1A6.97 6.97 0 015.47 12c0-.73.13-1.44.36-2.1V7.07H2.18a11 11 0 000 9.87l3.66-2.84z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38z" />
            </svg>
            {submittingProvider === "google" ? "Redirecting…" : "Continue with Google"}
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
