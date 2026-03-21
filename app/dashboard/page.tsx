"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useAction } from "convex/react";
import { useRouter } from "next/navigation";
import { api } from "@/convex/_generated/api";

const FREE_TIER_LIMIT = 3;

function formatDate(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isExpired(expiresAt: number | undefined): boolean {
  if (!expiresAt) return false;
  return expiresAt <= Date.now();
}

export default function DashboardPage() {
  const router = useRouter();
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [newApiKey, setNewApiKey] = useState<string | null>(null);
  const [showRegenConfirm, setShowRegenConfirm] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [isUpgrading, setIsUpgrading] = useState(false);
  const [isManagingBilling, setIsManagingBilling] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);

  // Read session token from localStorage on mount
  useEffect(() => {
    const storedSession = localStorage.getItem("msa_session");
    if (!storedSession) {
      router.push("/auth");
      return;
    }
    setSessionToken(storedSession);
  }, [router]);

  const profile = useQuery(
    api.dashboard.getUserProfile,
    sessionToken ? { sessionToken } : "skip",
  );
  const artifacts = useQuery(
    api.dashboard.listMyArtifacts,
    sessionToken ? { sessionToken } : "skip",
  );
  const regenerateApiKeyMutation = useMutation(api.magicLink.regenerateApiKey);
  const createCheckoutAction = useAction(api.dashboardActions.createCheckout);
  const createBillingPortalSessionAction = useAction(
    api.dashboardActions.createBillingPortalSession,
  );

  // Redirect if not verified or user not found
  useEffect(() => {
    if (profile === null || (profile && !profile.isVerified)) {
      router.push("/auth");
    }
  }, [profile, router]);

  // Loading state (profile === undefined means query is still loading)
  if (!sessionToken || profile === undefined) {
    return (
      <main className="min-h-screen bg-gray-50">
        <div className="max-w-4xl mx-auto px-4 py-8">
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
            <span className="ml-3 text-gray-600">Loading...</span>
          </div>
        </div>
      </main>
    );
  }

  // Profile is null (user not found) or not verified — redirect in progress
  if (!profile || !profile.isVerified) {
    return null;
  }

  const activeArtifacts = (artifacts ?? []).filter(
    (a) => !isExpired(a.expiresAt),
  );
  const expiredArtifacts = (artifacts ?? []).filter((a) =>
    isExpired(a.expiresAt),
  );
  const activeCount = activeArtifacts.length;

  async function handleCopyUrl(url: string, artifactId: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(artifactId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Fallback - silently fail
    }
  }

  async function handleCopyKey() {
    if (!newApiKey) return;
    try {
      await navigator.clipboard.writeText(newApiKey);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      // Fallback
    }
  }

  async function handleUpgrade() {
    if (!sessionToken) return;
    setIsUpgrading(true);
    setBillingError(null);

    try {
      const checkoutUrl = await createCheckoutAction({ sessionToken });
      window.location.href = checkoutUrl;
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Failed to create checkout";
      setBillingError(message);
    } finally {
      setIsUpgrading(false);
    }
  }

  async function handleManageBilling() {
    if (!sessionToken) return;
    setIsManagingBilling(true);
    setBillingError(null);

    try {
      const portalUrl = await createBillingPortalSessionAction({
        sessionToken,
      });
      window.location.href = portalUrl;
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to open billing portal";
      setBillingError(message);
    } finally {
      setIsManagingBilling(false);
    }
  }

  async function handleRegenerate() {
    if (!sessionToken) return;
    setIsRegenerating(true);
    setShowRegenConfirm(false);

    try {
      const result = await regenerateApiKeyMutation({ sessionToken });
      if (result.success && result.apiKey) {
        setNewApiKey(result.apiKey);
        setCopiedKey(false);
      }
    } catch {
      // Error handling
    } finally {
      setIsRegenerating(false);
    }
  }

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="max-w-4xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
            <p className="text-gray-600 mt-1">{profile.email}</p>
          </div>
          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${
                profile.plan === "pro"
                  ? "bg-purple-100 text-purple-800"
                  : "bg-gray-100 text-gray-800"
              }`}
            >
              {profile.plan === "pro" ? "Pro" : "Free"}
            </span>
            {profile.plan === "free" && (
              <button
                onClick={handleUpgrade}
                disabled={isUpgrading}
                className="text-sm bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 disabled:opacity-50 transition-colors"
              >
                {isUpgrading ? "Redirecting..." : "Upgrade to Pro"}
              </button>
            )}
            {profile.plan === "pro" && (
              <button
                onClick={handleManageBilling}
                disabled={isManagingBilling}
                className="text-sm bg-gray-100 text-gray-800 px-4 py-2 rounded-md hover:bg-gray-200 disabled:opacity-50 transition-colors"
              >
                {isManagingBilling ? "Opening..." : "Manage Billing"}
              </button>
            )}
          </div>
        </div>

        {/* Billing error message */}
        {billingError && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-sm text-red-600">{billingError}</p>
          </div>
        )}

        {/* Quota indicator for free users */}
        {profile.plan === "free" && (
          <div className="mb-6 bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">
                Active artifacts:{" "}
                <span className="font-medium text-gray-900">
                  {activeCount} of {FREE_TIER_LIMIT}
                </span>
              </span>
              <div className="w-32 h-2 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    activeCount >= FREE_TIER_LIMIT
                      ? "bg-red-500"
                      : activeCount >= FREE_TIER_LIMIT - 1
                        ? "bg-yellow-500"
                        : "bg-green-500"
                  }`}
                  style={{
                    width: `${Math.min((activeCount / FREE_TIER_LIMIT) * 100, 100)}%`,
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* API Key Section */}
        <div className="mb-8 bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            API Key
          </h2>

          {newApiKey ? (
            <div>
              <div className="bg-yellow-50 border border-yellow-200 rounded-md p-4 mb-4">
                <div className="flex items-start">
                  <svg
                    className="w-5 h-5 text-yellow-600 mr-2 flex-shrink-0 mt-0.5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                    />
                  </svg>
                  <p className="text-sm text-yellow-800">
                    <strong>Copy this key now!</strong> It will not be shown
                    again.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 mb-4">
                <code className="flex-1 bg-gray-100 border border-gray-200 rounded-md px-3 py-2 text-sm font-mono text-gray-900 break-all">
                  {newApiKey}
                </code>
                <button
                  onClick={handleCopyKey}
                  className="px-3 py-2 bg-gray-100 border border-gray-200 rounded-md hover:bg-gray-200 transition-colors text-sm"
                >
                  {copiedKey ? "Copied!" : "Copy"}
                </button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-gray-600 mb-4">
              Your API key is stored securely. It was shown once when generated.
              If you need a new one, regenerate it below.
            </p>
          )}

          {!showRegenConfirm ? (
            <button
              onClick={() => setShowRegenConfirm(true)}
              disabled={isRegenerating}
              className="text-sm text-red-600 hover:text-red-800 disabled:opacity-50"
            >
              Regenerate API Key
            </button>
          ) : (
            <div className="mt-2 p-4 bg-red-50 border border-red-200 rounded-md">
              <p className="text-sm text-red-600 mb-3">
                This will invalidate your current API key. All existing
                integrations using the old key will stop working.
              </p>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleRegenerate}
                  disabled={isRegenerating}
                  className="text-sm bg-red-600 text-white px-4 py-2 rounded-md hover:bg-red-700 disabled:opacity-50 transition-colors"
                >
                  {isRegenerating ? "Regenerating..." : "Confirm Regeneration"}
                </button>
                <button
                  onClick={() => setShowRegenConfirm(false)}
                  className="text-sm text-gray-500 hover:text-gray-700 px-4 py-2"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Artifacts Section */}
        <div>
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Your Artifacts
          </h2>

          {artifacts === undefined ? (
            <div className="text-center py-8">
              <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
            </div>
          ) : activeArtifacts.length === 0 && expiredArtifacts.length === 0 ? (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8 text-center">
              <div className="mx-auto w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mb-4">
                <svg
                  className="w-6 h-6 text-gray-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                  />
                </svg>
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                No artifacts yet
              </h3>
              <p className="text-gray-600 mb-4">
                Deploy your first artifact using the API. Send HTML in a single
                request and get a live public URL.
              </p>
              <a
                href="/docs"
                className="inline-flex items-center text-blue-600 hover:text-blue-800 font-medium"
              >
                Get started with the docs
                <svg
                  className="w-4 h-4 ml-1"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 5l7 7-7 7"
                  />
                </svg>
              </a>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Active artifacts */}
              {activeArtifacts.map((artifact) => (
                <div
                  key={artifact.artifactId}
                  className="bg-white rounded-lg shadow-sm border border-gray-200 p-4"
                >
                  <div className="flex items-start justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-sm font-mono font-medium text-gray-900">
                          {artifact.artifactId}
                        </span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                          Active
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-sm text-blue-600 truncate">
                          {artifact.url}
                        </span>
                        <button
                          onClick={() =>
                            handleCopyUrl(artifact.url, artifact.artifactId)
                          }
                          className="flex-shrink-0 text-xs px-2 py-1 bg-gray-100 border border-gray-200 rounded hover:bg-gray-200 transition-colors"
                          aria-label={`Copy URL for ${artifact.artifactId}`}
                        >
                          {copiedId === artifact.artifactId
                            ? "Copied!"
                            : "Copy"}
                        </button>
                      </div>
                      <div className="flex items-center gap-4 text-xs text-gray-500">
                        <span>Created: {formatDate(artifact.createdAt)}</span>
                        <span>Updated: {formatDate(artifact.updatedAt)}</span>
                        {artifact.expiresAt && (
                          <span>
                            Expires: {formatDate(artifact.expiresAt)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              {/* Expired artifacts */}
              {expiredArtifacts.length > 0 && (
                <div className="mt-6">
                  <h3 className="text-sm font-medium text-gray-500 mb-3">
                    Expired
                  </h3>
                  {expiredArtifacts.map((artifact) => (
                    <div
                      key={artifact.artifactId}
                      className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 opacity-60 mb-3"
                    >
                      <div className="flex items-start justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-sm font-mono font-medium text-gray-900">
                              {artifact.artifactId}
                            </span>
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-orange-100 text-orange-800">
                              Expired
                            </span>
                          </div>
                          <div className="flex items-center gap-4 text-xs text-gray-500">
                            <span>
                              Created: {formatDate(artifact.createdAt)}
                            </span>
                            {artifact.expiresAt && (
                              <span>
                                Expired: {formatDate(artifact.expiresAt)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
