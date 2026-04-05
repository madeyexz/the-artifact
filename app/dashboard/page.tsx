"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { useAction, useConvexAuth, useMutation, useQuery } from "convex/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/convex/_generated/api";
import { PageHeader } from "@/components/PageHeader";
import {
  captureAnalyticsEvent,
  identifyAnalyticsUser,
  resetAnalyticsIdentity,
} from "@/lib/analytics/client";

const SITE_URL =
  process.env.NEXT_PUBLIC_CONVEX_SITE_URL ?? "https://your-site.convex.site";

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

function SkeletonPulse({ className }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded bg-site-border/40 ${className ?? ""}`}
    />
  );
}

function DashboardSkeleton() {
  return (
    <main className="max-w-6xl mx-auto px-6 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <SkeletonPulse className="h-7 w-40 mb-2" />
          <SkeletonPulse className="h-4 w-56" />
        </div>
      </div>

      {/* Usage bar */}
      <div className="mb-6">
        <SkeletonPulse className="h-12 w-full rounded-lg" />
      </div>

      {/* Cards grid */}
      <div className="mb-8 grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* API Key card skeleton */}
        <div className="bg-site-bg-card rounded-lg border border-site-border p-6">
          <div className="flex items-center justify-between mb-4">
            <SkeletonPulse className="h-5 w-20" />
            <SkeletonPulse className="h-4 w-14" />
          </div>
          <SkeletonPulse className="h-4 w-full mb-2" />
          <SkeletonPulse className="h-4 w-3/4 mb-4" />
          <div className="pt-4 border-t border-site-border-subtle">
            <SkeletonPulse className="h-10 w-full rounded-lg" />
          </div>
        </div>

        {/* Quick start card skeleton */}
        <div className="bg-site-bg-card rounded-lg border border-site-border p-6 flex flex-col">
          <SkeletonPulse className="h-5 w-28 mb-2" />
          <SkeletonPulse className="h-4 w-full mb-4" />
          <SkeletonPulse className="h-16 w-full rounded-md mb-3 mt-auto" />
          <SkeletonPulse className="h-10 w-full rounded-md" />
        </div>
      </div>

      {/* Artifacts section */}
      <div>
        <SkeletonPulse className="h-5 w-32 mb-4" />
        <div className="bg-site-bg-card rounded-lg border border-site-border overflow-hidden">
          <div className="px-4 py-3 border-b border-site-border">
            <SkeletonPulse className="h-3 w-full" />
          </div>
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="px-4 py-3 border-b border-site-border-subtle last:border-0"
            >
              <SkeletonPulse className="h-4 w-full" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const { signOut } = useAuthActions();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const [newApiKey, setNewApiKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [showRegenConfirm, setShowRegenConfirm] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isGeneratingKey, setIsGeneratingKey] = useState(false);
  const [isUpgrading, setIsUpgrading] = useState(false);
  const [isManagingBilling, setIsManagingBilling] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [hasEnsuredUser, setHasEnsuredUser] = useState(false);
  const [hasTrackedDashboard, setHasTrackedDashboard] = useState(false);
  const [sortBy, setSortBy] = useState<"name" | "views" | "created">("created");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push("/auth");
    }
  }, [isAuthenticated, isLoading, router]);

  const dashboardData = useQuery(
    api.dashboard.getDashboardData,
    isAuthenticated ? {} : "skip",
  );

  const profile = dashboardData?.profile ?? undefined;
  const artifacts = dashboardData?.artifacts ?? undefined;

  const generateApiKeyMutation = useMutation(api.apiKeys.generate);
  const regenerateApiKeyMutation = useMutation(api.apiKeys.regenerate);
  const deleteArtifactMutation = useMutation(api.dashboard.deleteMyArtifact);
  const ensureCurrentUserMutation = useMutation(api.users.ensureCurrentUser);
  const createCheckoutAction = useAction(api.dashboardActions.createCheckout);
  const createBillingPortalSessionAction = useAction(
    api.dashboardActions.createBillingPortalSession,
  );

  // Only sync user record when profile indicates it's needed
  useEffect(() => {
    if (!isAuthenticated || hasEnsuredUser || !profile?.needsSync) {
      return;
    }

    setHasEnsuredUser(true);
    void ensureCurrentUserMutation({});
  }, [ensureCurrentUserMutation, hasEnsuredUser, isAuthenticated, profile?.needsSync]);

  useEffect(() => {
    if (!profile?.analyticsUserId) {
      return;
    }

    identifyAnalyticsUser(`user:${profile.analyticsUserId}`, {
      email: profile.email,
      plan: profile.plan,
      source_surface: "dashboard",
    });

    if (!hasTrackedDashboard) {
      captureAnalyticsEvent("dashboard_loaded", {
        source_surface: "dashboard",
        plan: profile.plan,
        has_api_key: profile.hasApiKey,
      });
      setHasTrackedDashboard(true);
    }
  }, [
    hasTrackedDashboard,
    profile?.analyticsUserId,
    profile?.email,
    profile?.hasApiKey,
    profile?.plan,
  ]);

  if (isLoading || (isAuthenticated && dashboardData === undefined)) {
    return (
      <main className="min-h-screen">
        <PageHeader />
        <DashboardSkeleton />
      </main>
    );
  }

  if (!isAuthenticated || !profile) {
    return null;
  }

  const allArtifacts = artifacts ?? [];
  const activeCount = allArtifacts.filter((artifact) => !isExpired(artifact.expiresAt)).length;

  function toggleSort(col: "name" | "views" | "created") {
    if (sortBy === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir(col === "name" ? "asc" : "desc");
    }
  }

  const filteredArtifacts = searchQuery
    ? allArtifacts.filter((a) => {
        const q = searchQuery.toLowerCase();
        return (
          (a.title ?? "").toLowerCase().includes(q) ||
          a.artifactId.toLowerCase().includes(q)
        );
      })
    : allArtifacts;

  const sortedArtifacts = [...filteredArtifacts].sort((a, b) => {
    const dir = sortDir === "asc" ? 1 : -1;
    if (sortBy === "views") {
      return ((a.viewCount ?? 0) - (b.viewCount ?? 0)) * dir;
    }
    if (sortBy === "created") {
      return (a.createdAt - b.createdAt) * dir;
    }
    const nameA = (a.title ?? a.artifactId).toLowerCase();
    const nameB = (b.title ?? b.artifactId).toLowerCase();
    return nameA.localeCompare(nameB) * dir;
  });
  const hasVisibleApiKey = newApiKey !== null;
  const hasStoredApiKey = profile.hasApiKey;
  const hasPersistedApiKey = hasStoredApiKey || hasVisibleApiKey;
  const currentPlan = profile.plan;

  async function handleSignOut() {
    resetAnalyticsIdentity();
    await signOut();
    router.push("/auth");
  }

  async function handleDelete(artifactId: string) {
    setIsDeleting(true);
    try {
      await deleteArtifactMutation({ artifactId });
      captureAnalyticsEvent("artifact_deleted_confirmed", {
        source_surface: "dashboard",
        artifact_id: artifactId,
      });
    } finally {
      setIsDeleting(false);
      setDeleteConfirmId(null);
    }
  }

  async function handleCopyUrl(url: string, artifactId: string) {
    try {
      await navigator.clipboard.writeText(url);
      captureAnalyticsEvent("artifact_url_copied", {
        source_surface: "dashboard",
        artifact_id: artifactId,
      });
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
      captureAnalyticsEvent("api_key_copied", {
        source_surface: "dashboard",
      });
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
      captureAnalyticsEvent("upgrade_cta_clicked", {
        source_surface: "dashboard",
        plan: currentPlan,
      });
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
      captureAnalyticsEvent("billing_portal_clicked", {
        source_surface: "dashboard",
        plan: currentPlan,
      });
      const redirectUrl = await createBillingPortalSessionAction({});
      window.location.href = redirectUrl;
    } catch {
      setBillingError(BILLING_ERROR_MESSAGE);
    } finally {
      setIsManagingBilling(false);
    }
  }

  return (
    <>
      <PageHeader>
        {currentPlan === "free" ? (
          <button
            onClick={() => {
              void handleUpgrade();
            }}
            disabled={isUpgrading}
            className="inline-flex items-center gap-1.5 text-xs bg-site-blue text-white px-4 py-1.5 rounded-md hover:bg-site-blue-bright hover:shadow-[0_0_20px_rgba(59,130,246,0.3)] disabled:opacity-50 transition-all duration-200 font-medium"
          >
            <span className="bg-white/20 text-white text-[10px] px-1.5 py-0.5 rounded">Free</span>
            {isUpgrading ? "Redirecting..." : "Upgrade to Pro"}
          </button>
        ) : (
          <button
            onClick={() => {
              void handleManageBilling();
            }}
            disabled={isManagingBilling}
            className="inline-flex items-center gap-1.5 text-xs bg-purple-900/40 text-purple-400 border border-purple-800/50 px-4 py-1.5 rounded-md hover:bg-purple-900/60 disabled:opacity-50 transition-colors font-medium"
          >
            <span className="bg-purple-500 text-white text-[10px] px-1.5 py-0.5 rounded">Pro</span>
            {isManagingBilling ? "Opening..." : "Manage Billing"}
          </button>
        )}
        <button
          onClick={() => {
            void handleSignOut();
          }}
          className="text-xs text-site-text-muted hover:text-site-text px-3 py-1.5 transition-colors"
        >
          Log out
        </button>
      </PageHeader>

      <main className="max-w-6xl mx-auto px-6 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold text-site-text">Dashboard</h1>
            <p className="text-site-text-dim mt-1">{profile.email}</p>
            {profile.workspaceId && (
              <p className="text-xs text-site-text-dim mt-1">
                Workspace <span className="font-mono text-site-text">{profile.workspaceId}</span>
                {profile.workspaceStatus ? ` · ${profile.workspaceStatus}` : ""}
              </p>
            )}
          </div>
        </div>

        {billingError && (
          <div className="mb-6 bg-red-900/30 border border-red-800/50 rounded-lg p-4">
            <p className="text-sm text-red-400">{billingError}</p>
          </div>
        )}

        {currentPlan === "free" && (
          <div className="mb-6 bg-site-bg-card rounded-lg border border-site-border p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-site-text-muted">
                Active artifacts:{" "}
                <span className="font-medium text-site-text">
                  {activeCount} of {FREE_TIER_LIMIT}
                </span>
              </span>
            </div>
          </div>
        )}

        <div className="mb-8 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-site-bg-card rounded-lg border border-site-border p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-site-text">Workspace Key</h2>
              {hasPersistedApiKey && (
                <span className="inline-flex items-center gap-1.5 text-xs text-site-green">
                  <span className="w-1.5 h-1.5 rounded-full bg-site-green" />
                  Active
                </span>
              )}
            </div>

            {hasVisibleApiKey ? (
              <div className="space-y-3">
                <div className="flex items-start gap-2.5 bg-site-amber/10 border border-site-amber/20 rounded-lg px-3.5 py-3">
                  <svg className="w-4 h-4 text-site-amber mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <p className="text-sm text-site-amber leading-snug">
                    <strong className="font-semibold">Copy this key now</strong> — it won&apos;t be shown again.
                  </p>
                </div>
                <div className="group relative bg-site-bg-elevated border border-site-border rounded-lg p-3">
                  <code className="block text-sm font-mono text-site-text break-all pr-16 leading-relaxed">
                    {newApiKey}
                  </code>
                  <button
                    onClick={() => {
                      void handleCopyKey();
                    }}
                    className="absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-site-bg-card border border-site-border text-site-text-muted hover:text-site-text hover:border-site-text-dim transition-colors"
                  >
                    {copiedKey ? (
                      <>
                        <svg className="w-3.5 h-3.5 text-site-green" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                        Copied
                      </>
                    ) : (
                      <>
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                        Copy
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-site-text-muted leading-relaxed">
                {hasPersistedApiKey
                  ? "Your workspace key is stored securely. Regenerating will revoke the current key immediately, but your existing artifacts will remain live."
                  : "Generate a workspace key to authenticate requests, or let agents bootstrap a sandbox workspace via POST /v1/workspaces."}
              </p>
            )}

            <div className="mt-4 pt-4 border-t border-site-border-subtle">
              {!hasStoredApiKey ? (
                <button
                  onClick={() => {
                    void handleGenerateKey();
                  }}
                  disabled={isGeneratingKey}
                  className="w-full text-sm bg-site-blue text-white px-4 py-2.5 rounded-lg hover:bg-site-blue-bright disabled:opacity-50 transition-colors font-medium"
                >
                  {isGeneratingKey ? "Generating..." : "Generate API Key"}
                </button>
              ) : !showRegenConfirm ? (
                <button
                  onClick={() => setShowRegenConfirm(true)}
                  disabled={isGeneratingKey}
                  className="inline-flex items-center gap-1.5 text-sm text-site-text-dim hover:text-red-400 disabled:opacity-50 transition-colors"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
                  Regenerate key
                </button>
              ) : (
                <div className="p-3.5 bg-red-950/40 border border-red-900/40 rounded-lg">
                  <p className="text-sm text-red-400 mb-3">
                    This will invalidate your current API key immediately.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        void handleGenerateKey();
                      }}
                      disabled={isGeneratingKey}
                      className="text-sm bg-red-600 text-white px-4 py-2 rounded-md hover:bg-red-500 disabled:opacity-50 transition-colors font-medium"
                    >
                      {isGeneratingKey ? "Regenerating..." : "Confirm"}
                    </button>
                    <button
                      onClick={() => setShowRegenConfirm(false)}
                      className="text-sm text-site-text-muted hover:text-site-text px-3 py-2 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="bg-site-bg-card rounded-lg border border-site-border p-6 flex flex-col">
            <h2 className="text-lg font-semibold text-site-text mb-2">Quick start</h2>
            <p className="text-sm text-site-text-muted mb-4">Agents can either create a sandbox workspace first or use this claimed workspace key directly.</p>
            <div className="bg-site-bg-elevated rounded-md border border-site-border px-3 py-2 overflow-x-auto mt-auto">
              <code className="text-xs font-mono text-site-text-muted whitespace-pre-wrap break-all">
                curl -X POST {SITE_URL}/v1/artifacts -H &quot;Authorization: Bearer {newApiKey ? (
                  <span className="relative inline text-site-blue-bright animate-key-shine">
                    <span className="relative z-10">{newApiKey}</span>
                    <span className="absolute inset-0 rounded bg-site-blue/15 blur-sm animate-glow-pulse" />
                  </span>
                ) : "your_artifact_api_key"}&quot; -H &quot;Content-Type: text/html&quot; -d &apos;&lt;h1&gt;Hello!&lt;/h1&gt;&apos;
              </code>
            </div>
            <button
              onClick={() => {
                const apiKey = newApiKey ?? "your_artifact_api_key";
                const cmd = `# my-site.io — Publish HTML to a live public URL
# Docs: https://my-site.io/docs
# Full API skill reference (plain text): https://my-site.io/skill.md
#
# CREATE: POST /v1/artifacts  → returns { "id": "...", "url": "https://..." }
# UPDATE: PUT /v1/artifacts/:id  → same response shape, URL stays the same
# LIST:   GET /v1/artifacts  → returns array of your artifacts
# DELETE: DELETE /v1/artifacts/:id
#
# Tips:
# - For large HTML or to avoid shell escaping, write to a temp file and use -d @file.html.
# - Generate a complete HTML page (with <html>, <head>, <body>), not just a fragment.
# - The response JSON contains the public "url" — show it to the user.
# - Set X-Artifact-Title header to give the artifact a display name.
# - You can also send Content-Type: application/json with a json-render spec (see docs for catalog components).
# - Fetch https://my-site.io/skill.md for the complete API reference as plain text.

curl -X POST ${SITE_URL}/v1/artifacts \\
  -H "Authorization: Bearer ${apiKey}" \\
  -H "Content-Type: text/html" \\
  -d '<html><body><h1>Hello World</h1></body></html>'`;
                void navigator.clipboard.writeText(cmd).then(() => {
                  setCopiedCmd(true);
                  setTimeout(() => setCopiedCmd(false), 2000);
                });
              }}
              className="mt-3 w-full text-sm px-3 py-2 bg-site-blue text-white rounded-md hover:bg-site-blue-bright transition-colors font-medium"
            >
              {copiedCmd ? "Copied!" : "Copy prompt"}
            </button>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-site-text">
              Your Artifacts
            </h2>
            {allArtifacts.length > 0 && (
              <input
                type="text"
                placeholder="Search artifacts..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="text-sm px-3 py-1.5 bg-site-bg-elevated border border-site-border rounded-md text-site-text placeholder:text-site-text-dim focus:outline-none focus:border-site-blue w-56"
              />
            )}
          </div>

          {allArtifacts.length === 0 ? (
            <div className="bg-site-bg-card rounded-lg border border-site-border p-8 text-center">
              <h3 className="text-lg font-medium text-site-text mb-2">
                No artifacts yet
              </h3>
              <p className="text-site-text-muted mb-4">
                Deploy your first artifact using the API. Send HTML in a single
                request and get a live public URL.
              </p>
              <a
                href="/docs"
                className="inline-flex items-center text-site-blue hover:text-site-blue-bright font-medium"
              >
                Get started with the docs
              </a>
            </div>
          ) : (
            <>
            {/* Table view for larger screens */}
            <div className="hidden md:block bg-site-bg-card rounded-lg border border-site-border overflow-x-auto">
              <table className="w-full table-fixed">
                <colgroup>
                  <col className="w-[18%]" />
                  <col className="w-[46%]" />
                  <col className="w-[10%]" />
                  <col className="w-[14%]" />
                  <col className="w-[12%]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-site-border text-left text-xs text-site-text-dim uppercase tracking-wider">
                    <th className="px-4 py-3 font-medium">
                      <button onClick={() => toggleSort("name")} className="hover:text-site-text transition-colors">
                        Name {sortBy === "name" ? (sortDir === "asc" ? "↑" : "↓") : ""}
                      </button>
                    </th>
                    <th className="px-4 py-3 font-medium">URL</th>
                    <th className="px-4 py-3 font-medium">
                      <button onClick={() => toggleSort("views")} className="hover:text-site-text transition-colors">
                        Views {sortBy === "views" ? (sortDir === "asc" ? "↑" : "↓") : ""}
                      </button>
                    </th>
                    <th className="px-4 py-3 font-medium">
                      <button onClick={() => toggleSort("created")} className="hover:text-site-text transition-colors">
                        Created {sortBy === "created" ? (sortDir === "asc" ? "↑" : "↓") : ""}
                      </button>
                    </th>
                    <th className="px-4 py-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-site-border-subtle">
                  {sortedArtifacts.map((artifact) => {
                    const expired = isExpired(artifact.expiresAt);
                    return (
                      <tr key={artifact.artifactId} className={expired ? "opacity-60" : ""}>
                        <td className="px-4 py-3 text-sm text-site-text">
                          {artifact.title ? (
                            <span className="font-medium">{artifact.title}</span>
                          ) : (
                            <span className="font-mono text-site-text-muted">{artifact.artifactId}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 overflow-hidden">
                          <div className="flex items-center gap-2 min-w-0">
                            <button
                              onClick={() => {
                                void handleCopyUrl(artifact.url, artifact.artifactId);
                              }}
                              className="flex-shrink-0 text-xs px-2 py-1 bg-site-bg-elevated border border-site-border rounded hover:bg-site-border transition-colors whitespace-nowrap text-site-text-muted"
                            >
                              {copiedId === artifact.artifactId ? "Copied!" : "Copy"}
                            </button>
                            <a
                              href={artifact.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm text-site-blue truncate hover:underline block min-w-0"
                              title={artifact.url}
                            >
                              {artifact.url}
                            </a>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-sm text-site-text-muted">
                          {artifact.viewCount ?? 0}
                        </td>
                        <td className="px-4 py-3 text-xs text-site-text-dim">
                          {formatDate(artifact.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          {deleteConfirmId === artifact.artifactId ? (
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-red-400">Are you sure?</span>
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
                                className="text-xs text-site-text-muted hover:text-site-text"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setDeleteConfirmId(artifact.artifactId)}
                              className="text-xs text-red-400 hover:text-red-300"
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

            {/* Card view for small screens */}
            <div className="md:hidden space-y-3">
              {allArtifacts.map((artifact) => {
                const expired = isExpired(artifact.expiresAt);
                return (
                  <div
                    key={artifact.artifactId}
                    className={`bg-site-bg-card rounded-lg border border-site-border p-4 space-y-3 ${expired ? "opacity-60" : ""}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-site-text">
                        {artifact.title ? (
                          <span className="font-medium">{artifact.title}</span>
                        ) : (
                          <span className="font-mono text-site-text-muted">{artifact.artifactId}</span>
                        )}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                          expired
                            ? "bg-orange-900/30 text-orange-400"
                            : "bg-green-900/30 text-site-green"
                        }`}
                      >
                        {expired ? "Expired" : "Active"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      <a
                        href={artifact.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-site-blue truncate hover:underline"
                      >
                        {artifact.url}
                      </a>
                      <button
                        onClick={() => {
                          void handleCopyUrl(artifact.url, artifact.artifactId);
                        }}
                        className="flex-shrink-0 text-xs px-2 py-1 bg-site-bg-elevated border border-site-border rounded hover:bg-site-border transition-colors whitespace-nowrap text-site-text-muted"
                      >
                        {copiedId === artifact.artifactId ? "Copied!" : "Copy"}
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-xs text-site-text-dim">
                      <div className="flex items-center gap-4">
                        <span>{artifact.viewCount ?? 0} views</span>
                        <span>{formatDate(artifact.createdAt)}</span>
                      </div>
                      {deleteConfirmId === artifact.artifactId ? (
                        <div className="flex items-center gap-2">
                          <span className="text-red-400">Sure?</span>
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
                            className="text-site-text-muted hover:text-site-text"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setDeleteConfirmId(artifact.artifactId)}
                          className="text-red-400 hover:text-red-300"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            </>
          )}
        </div>
      </main>
    </>
  );
}
