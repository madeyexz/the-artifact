"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { useAction, useConvexAuth, useMutation, useQuery } from "convex/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/convex/_generated/api";

const FREE_TIER_LIMIT = 3;
const BILLING_ERROR_MESSAGE =
  "We couldn't start the billing flow right now. Please try again in a moment.";

function formatDate(timestamp: number) {
  const date = new Date(timestamp);
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isExpired(expiresAt: number | undefined) {
  if (!expiresAt) {
    return false;
  }
  return expiresAt <= Date.now();
}

export default function DashboardPage() {
  const router = useRouter();
  const { signOut } = useAuthActions();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const [newApiKey, setNewApiKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [showRegenConfirm, setShowRegenConfirm] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isGeneratingKey, setIsGeneratingKey] = useState(false);
  const [isUpgrading, setIsUpgrading] = useState(false);
  const [isManagingBilling, setIsManagingBilling] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push("/auth");
    }
  }, [isAuthenticated, isLoading, router]);

  const profile = useQuery(
    api.dashboard.getUserProfile,
    isAuthenticated ? {} : "skip",
  );
  const artifacts = useQuery(
    api.dashboard.listMyArtifacts,
    isAuthenticated ? {} : "skip",
  );
  const generateApiKeyMutation = useMutation(api.apiKeys.generate);
  const regenerateApiKeyMutation = useMutation(api.apiKeys.regenerate);
  const deleteArtifactMutation = useMutation(api.dashboard.deleteMyArtifact);
  const createCheckoutAction = useAction(api.dashboardActions.createCheckout);
  const createBillingPortalSessionAction = useAction(
    api.dashboardActions.createBillingPortalSession,
  );

  if (isLoading || (isAuthenticated && profile === undefined)) {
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

  if (!isAuthenticated || !profile) {
    return null;
  }

  const allArtifacts = artifacts ?? [];
  const activeCount = allArtifacts.filter((artifact) => !isExpired(artifact.expiresAt)).length;
  const hasVisibleApiKey = newApiKey !== null;
  const hasStoredApiKey = profile.hasApiKey;
  const hasPersistedApiKey = hasStoredApiKey || hasVisibleApiKey;

  async function handleSignOut() {
    await signOut();
    router.push("/auth");
  }

  async function handleDelete(artifactId: string) {
    setIsDeleting(true);
    try {
      await deleteArtifactMutation({ artifactId });
    } finally {
      setIsDeleting(false);
      setDeleteConfirmId(null);
    }
  }

  async function handleCopyUrl(url: string, artifactId: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(artifactId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard failures.
    }
  }

  async function handleCopyKey() {
    if (!newApiKey) {
      return;
    }

    try {
      await navigator.clipboard.writeText(newApiKey);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      // Ignore clipboard failures.
    }
  }

  async function handleGenerateKey() {
    setIsGeneratingKey(true);
    setShowRegenConfirm(false);

    try {
      const result = hasStoredApiKey
        ? await regenerateApiKeyMutation({})
        : await generateApiKeyMutation({});

      if (result.success && result.apiKey) {
        setNewApiKey(result.apiKey);
        setCopiedKey(false);
      }
    } finally {
      setIsGeneratingKey(false);
    }
  }

  async function handleUpgrade() {
    setIsUpgrading(true);
    setBillingError(null);

    try {
      const redirectUrl = await createCheckoutAction({});
      window.location.href = redirectUrl;
    } catch {
      setBillingError(BILLING_ERROR_MESSAGE);
    } finally {
      setIsUpgrading(false);
    }
  }

  async function handleManageBilling() {
    setIsManagingBilling(true);
    setBillingError(null);

    try {
      const redirectUrl = await createBillingPortalSessionAction({});
      window.location.href = redirectUrl;
    } catch {
      setBillingError(BILLING_ERROR_MESSAGE);
    } finally {
      setIsManagingBilling(false);
    }
  }

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
            <p className="text-gray-600 mt-1">{profile.email}</p>
          </div>
          <div className="flex items-center gap-3">
            <a
              href="/docs"
              className="text-sm text-gray-500 hover:text-gray-700 px-3 py-2 transition-colors"
            >
              Docs
            </a>
            {profile.plan === "free" ? (
              <button
                onClick={() => {
                  void handleUpgrade();
                }}
                disabled={isUpgrading}
                className="inline-flex items-center gap-1.5 text-sm bg-blue-600 text-white px-4 py-2 rounded-full hover:bg-blue-700 disabled:opacity-50 transition-colors font-medium"
              >
                <span className="bg-white/20 text-white text-xs px-1.5 py-0.5 rounded-full">Free</span>
                {isUpgrading ? "Redirecting..." : "Upgrade to Pro"}
              </button>
            ) : (
              <button
                onClick={() => {
                  void handleManageBilling();
                }}
                disabled={isManagingBilling}
                className="inline-flex items-center gap-1.5 text-sm bg-purple-100 text-purple-800 px-4 py-2 rounded-full hover:bg-purple-200 disabled:opacity-50 transition-colors font-medium"
              >
                <span className="bg-purple-800 text-white text-xs px-1.5 py-0.5 rounded-full">Pro</span>
                {isManagingBilling ? "Opening..." : "Manage Billing"}
              </button>
            )}
            <button
              onClick={() => {
                void handleSignOut();
              }}
              className="text-sm text-gray-500 hover:text-gray-700 px-3 py-2 transition-colors"
            >
              Log out
            </button>
          </div>
        </div>

        {billingError && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-sm text-red-600">{billingError}</p>
          </div>
        )}

        {profile.plan === "free" && (
          <div className="mb-6 bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">
                Active artifacts:{" "}
                <span className="font-medium text-gray-900">
                  {activeCount} of {FREE_TIER_LIMIT}
                </span>
              </span>
            </div>
          </div>
        )}

        <div className="mb-8 bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">API Key</h2>

          {hasVisibleApiKey ? (
            <div className="mb-4">
              <div className="bg-yellow-50 border border-yellow-200 rounded-md p-4 mb-4">
                <p className="text-sm text-yellow-800">
                  <strong>Copy this key now!</strong> It will not be shown
                  again.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 bg-gray-100 border border-gray-200 rounded-md px-3 py-2 text-sm font-mono text-gray-900 break-all">
                  {newApiKey}
                </code>
                <button
                  onClick={() => {
                    void handleCopyKey();
                  }}
                  className="px-3 py-2 bg-gray-100 border border-gray-200 rounded-md hover:bg-gray-200 transition-colors text-sm"
                >
                  {copiedKey ? "Copied!" : "Copy"}
                </button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-gray-600 mb-4">
              {hasPersistedApiKey
                ? "Your API key is stored securely. Regenerating will revoke the current key immediately, but your existing artifacts will remain live."
                : "Generate an API key to authenticate requests to the artifact API."}
            </p>
          )}

          {!hasStoredApiKey ? (
            <button
              onClick={() => {
                void handleGenerateKey();
              }}
              disabled={isGeneratingKey}
              className="text-sm bg-gray-900 text-white px-4 py-2 rounded-md hover:bg-gray-800 disabled:opacity-50 transition-colors"
            >
              {isGeneratingKey ? "Generating..." : "Generate API Key"}
            </button>
          ) : !showRegenConfirm ? (
            <button
              onClick={() => setShowRegenConfirm(true)}
              disabled={isGeneratingKey}
              className="text-sm text-red-600 hover:text-red-800 disabled:opacity-50"
            >
              Regenerate API Key
            </button>
          ) : (
            <div className="mt-2 p-4 bg-red-50 border border-red-200 rounded-md">
              <p className="text-sm text-red-600 mb-3">
                This will invalidate your current API key.
              </p>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    void handleGenerateKey();
                  }}
                  disabled={isGeneratingKey}
                  className="text-sm bg-red-600 text-white px-4 py-2 rounded-md hover:bg-red-700 disabled:opacity-50 transition-colors"
                >
                  {isGeneratingKey ? "Regenerating..." : "Confirm Regeneration"}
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

        <div>
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Your Artifacts
          </h2>

          {artifacts === undefined ? (
            <div className="text-center py-8">
              <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
            </div>
          ) : allArtifacts.length === 0 ? (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8 text-center">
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
              </a>
            </div>
          ) : (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-xs text-gray-500 uppercase tracking-wider">
                    <th className="px-4 py-3 font-medium">ID</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">URL</th>
                    <th className="px-4 py-3 font-medium">Views</th>
                    <th className="px-4 py-3 font-medium">Created</th>
                    <th className="px-4 py-3 font-medium">Updated</th>
                    <th className="px-4 py-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {allArtifacts.map((artifact) => {
                    const expired = isExpired(artifact.expiresAt);
                    return (
                      <tr key={artifact.artifactId} className={expired ? "opacity-60" : ""}>
                        <td className="px-4 py-3 text-sm font-mono font-medium text-gray-900">
                          {artifact.artifactId}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                              expired
                                ? "bg-orange-100 text-orange-800"
                                : "bg-green-100 text-green-800"
                            }`}
                          >
                            {expired ? "Expired" : "Active"}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <a
                              href={artifact.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm text-blue-600 truncate hover:underline"
                            >
                              {artifact.url}
                            </a>
                            <button
                              onClick={() => {
                                void handleCopyUrl(artifact.url, artifact.artifactId);
                              }}
                              className="flex-shrink-0 text-xs px-2 py-1 bg-gray-100 border border-gray-200 rounded hover:bg-gray-200 transition-colors whitespace-nowrap"
                            >
                              {copiedId === artifact.artifactId ? "Copied!" : "Copy"}
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-600">
                          {artifact.viewCount ?? 0}
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-500">
                          {formatDate(artifact.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-500">
                          {formatDate(artifact.updatedAt)}
                        </td>
                        <td className="px-4 py-3">
                          {deleteConfirmId === artifact.artifactId ? (
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-red-600">Are you sure?</span>
                              <button
                                onClick={() => {
                                  void handleDelete(artifact.artifactId);
                                }}
                                disabled={isDeleting}
                                className="text-xs text-white bg-red-600 px-2 py-1 rounded hover:bg-red-700 disabled:opacity-50"
                              >
                                Confirm
                              </button>
                              <button
                                onClick={() => setDeleteConfirmId(null)}
                                className="text-xs text-gray-500 hover:text-gray-700"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setDeleteConfirmId(artifact.artifactId)}
                              className="text-xs text-red-600 hover:text-red-800"
                            >
                              Delete
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
