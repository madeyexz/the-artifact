"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { useAction, useConvexAuth, useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/convex/_generated/api";
import { AnonymousKeyStarter } from "@/components/AnonymousKeyStarter";
import { PageHeader } from "@/components/PageHeader";
import {
  captureAnalyticsEvent,
  identifyAnalyticsUser,
  resetAnalyticsIdentity,
} from "@/lib/analytics/client";
import { APP_ORIGIN, SITE_LABEL } from "@/lib/site";

const SITE_URL =
  process.env.NEXT_PUBLIC_CONVEX_SITE_URL ?? "https://your-site.convex.site";

const FREE_TIER_LIMIT = 3;
const BILLING_ERROR_MESSAGE =
  "We couldn't start the billing flow right now. Please try again in a moment.";
const BILLING_NOT_CONFIGURED_MESSAGE =
  "Billing is not configured for this instance. Free publishing still works; set STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, and STRIPE_PRO_PRICE_ID to enable paid upgrades.";

/** Build the Launch-in-Agent prompt with (optionally) the user's API key
 *  embedded. When the key is unknown (returning user post-refresh), we ship
 *  a template that tells the agent to ask for the key. */
function buildLaunchPrompt(apiKey: string | null): string {
  const keyLine = apiKey
    ? `Authorization: Bearer ${apiKey}`
    : `Authorization: Bearer <paste your ${SITE_LABEL} API key here>`;
  return [
    "I want to publish a document as a shareable web page so I can send a link to my client or team.",
    "",
    `Please use the ${SITE_LABEL} REST API to publish it:`,
    `- Endpoint: POST ${SITE_URL}/v1/artifacts`,
    `- Header: ${keyLine}`,
    "- Header: Content-Type: text/html",
    "- Body: the full HTML of my document",
    "",
    "After the POST succeeds, read the returned JSON and give me the public URL.",
    "",
    "If I paste a markdown or plain-text draft below, wrap it in a clean, well-styled HTML page first, then publish.",
    "",
    "---",
    "",
    "[paste your draft here]",
  ].join("\n");
}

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
  if (!expiresAt) return false;
  return expiresAt <= Date.now();
}

function getBillingErrorMessage(error: unknown) {
  const message =
    error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return message.toLowerCase().includes("billing") &&
    message.toLowerCase().includes("not configured")
    ? BILLING_NOT_CONFIGURED_MESSAGE
    : BILLING_ERROR_MESSAGE;
}

function SkeletonPulse({ className }: { className?: string }) {
  return <div className={`animate-pulse bg-rule/60 ${className ?? ""}`} />;
}

function DashboardSkeleton() {
  return (
    <main className="max-w-6xl mx-auto px-6 py-10">
      <SkeletonPulse className="h-3 w-48 mb-6" />
      <SkeletonPulse className="h-10 w-56 mb-3" />
      <SkeletonPulse className="h-4 w-40 mb-12" />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-0 border border-rule mb-10">
        <div className="p-6 border-b md:border-b-0 md:border-r border-rule">
          <SkeletonPulse className="h-3 w-24 mb-4" />
          <SkeletonPulse className="h-4 w-full mb-2" />
          <SkeletonPulse className="h-4 w-3/4 mb-5" />
          <SkeletonPulse className="h-10 w-full" />
        </div>
        <div className="p-6">
          <SkeletonPulse className="h-3 w-24 mb-4" />
          <SkeletonPulse className="h-16 w-full mb-3" />
          <SkeletonPulse className="h-10 w-full" />
        </div>
      </div>

      <SkeletonPulse className="h-4 w-32 mb-4" />
      <div className="border border-rule">
        {[1, 2, 3].map((i) => (
          <div key={i} className="px-4 py-4 border-b border-rule last:border-0">
            <SkeletonPulse className="h-4 w-full" />
          </div>
        ))}
      </div>
    </main>
  );
}

function PublicDashboardStarter() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <div className="mb-8 border-b border-rule pb-5 text-meta">
        Self-host starter
      </div>

      <div className="mb-10 grid gap-8 md:grid-cols-[0.95fr_1.05fr] md:items-start">
        <div>
          <h1 className="display-section mb-4 text-[clamp(36px,5vw,56px)]">
            Publish without<br />an account.
          </h1>
          <p className="max-w-md text-[15.5px] leading-7 text-graphite-strong">
            Generate a workspace API key for this deployment, paste it into an
            agent, and start storing public pages through the REST API.
          </p>
          <p className="mt-5 text-sm leading-6 text-graphite">
            Sign in later only if you want account-backed dashboard management,
            claiming, or paid-plan controls.
          </p>
        </div>

        <AnonymousKeyStarter sourceSurface="dashboard_public" compact />
      </div>
    </main>
  );
}

function StatusPill({
  kind,
  children,
}: {
  kind: "live" | "expired" | "warning";
  children: React.ReactNode;
}) {
  const color =
    kind === "live"
      ? "bg-success"
      : kind === "warning"
        ? "bg-warning"
        : "bg-error";
  return (
    <span className="inline-flex items-center gap-2 text-[12.5px] tabular-nums">
      <span aria-hidden="true" className={`inline-block h-1.5 w-1.5 ${color}`} />
      <span>{children}</span>
    </span>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextAction = searchParams?.get("next") ?? null;
  const { signOut } = useAuthActions();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const [newApiKey, setNewApiKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [showRegenConfirm, setShowRegenConfirm] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isGeneratingKey, setIsGeneratingKey] = useState(false);
  const [hasAutoGenerated, setHasAutoGenerated] = useState(false);
  const [hasAutoLaunched, setHasAutoLaunched] = useState(false);
  const [isUpgrading, setIsUpgrading] = useState(false);
  const [isManagingBilling, setIsManagingBilling] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [hasEnsuredUser, setHasEnsuredUser] = useState(false);
  const [hasTrackedDashboard, setHasTrackedDashboard] = useState(false);
  const [sortBy, setSortBy] = useState<"name" | "views" | "created">("created");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [searchQuery, setSearchQuery] = useState("");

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

  useEffect(() => {
    if (!isAuthenticated || hasEnsuredUser || !profile?.needsSync) return;
    setHasEnsuredUser(true);
    void ensureCurrentUserMutation({});
  }, [ensureCurrentUserMutation, hasEnsuredUser, isAuthenticated, profile?.needsSync]);

  useEffect(() => {
    if (!profile?.analyticsUserId) return;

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

  /**
   * Auto-generate an API key on first dashboard load for users who don't have
   * one yet. This is the first half of the Launch-in-Claude magical moment —
   * key arrives silently, user sees it once with copy affordance plus the
   * Launch card already primed. One-shot: only fires for brand new users.
   */
  useEffect(() => {
    if (
      !isAuthenticated ||
      dashboardData === undefined ||
      hasAutoGenerated ||
      isGeneratingKey ||
      newApiKey !== null ||
      profile?.hasApiKey !== false
    ) {
      return;
    }

    setHasAutoGenerated(true);
    setIsGeneratingKey(true);
    void (async () => {
      try {
        const result = await generateApiKeyMutation({});
        if (result?.success && result.apiKey) {
          setNewApiKey(result.apiKey);
          captureAnalyticsEvent("api_key_auto_generated", {
            source_surface: "dashboard",
          });
        }
      } finally {
        setIsGeneratingKey(false);
      }
    })();
  }, [
    isAuthenticated,
    dashboardData,
    hasAutoGenerated,
    isGeneratingKey,
    newApiKey,
    profile?.hasApiKey,
    generateApiKeyMutation,
  ]);

  /**
   * If the landing CTA was "Launch in Claude" (next=launch-claude), deep-link
   * into Claude automatically once a fresh key is in hand. Strip the param
   * afterwards so refreshes don't re-launch. Fires once.
   */
  useEffect(() => {
    if (
      hasAutoLaunched ||
      nextAction !== "launch-claude" ||
      newApiKey === null ||
      typeof window === "undefined"
    ) {
      return;
    }
    setHasAutoLaunched(true);
    const prompt = buildLaunchPrompt(newApiKey);
    const encoded = encodeURIComponent(prompt);
    // Claude opens the prompt in a new chat. If URL is too long, the popup
    // will land on a generic page; the in-dashboard Launch card is the
    // backup, which is always visible.
    if (encoded.length < 6000) {
      window.open(`https://claude.ai/new?q=${encoded}`, "_blank", "noopener");
      captureAnalyticsEvent("launch_agent_auto", {
        source_surface: "dashboard",
        agent: "claude",
      });
    }
    // Clean up the URL so refreshes don't retrigger.
    const url = new URL(window.location.href);
    url.searchParams.delete("next");
    router.replace(url.pathname + (url.search ? url.search : ""));
  }, [hasAutoLaunched, nextAction, newApiKey, router]);

  if (isLoading || (isAuthenticated && dashboardData === undefined)) {
    return (
      <main className="min-h-screen">
        <PageHeader />
        <DashboardSkeleton />
      </main>
    );
  }

  if (!isAuthenticated || !profile) {
    return (
      <>
        <PageHeader>
          <Link
            href="/auth"
            className="text-meta hover:text-ink px-2 py-1.5 transition-colors"
          >
            Sign in
          </Link>
        </PageHeader>
        <PublicDashboardStarter />
      </>
    );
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
  const billingConfigured = profile.billingConfigured ?? true;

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
      /* ignore */
    }
  }

  async function handleCopyKey() {
    if (!newApiKey) return;
    try {
      await navigator.clipboard.writeText(newApiKey);
      captureAnalyticsEvent("api_key_copied", { source_surface: "dashboard" });
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      /* ignore */
    }
  }

  async function handleCopyLaunchPrompt() {
    try {
      await navigator.clipboard.writeText(buildLaunchPrompt(newApiKey));
      captureAnalyticsEvent("launch_prompt_copied", {
        source_surface: "dashboard",
        has_key: newApiKey !== null,
      });
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      /* ignore */
    }
  }

  function buildLaunchUrl(agent: "claude" | "chatgpt"): string {
    const prompt = buildLaunchPrompt(newApiKey);
    const encoded = encodeURIComponent(prompt);
    if (agent === "claude") return `https://claude.ai/new?q=${encoded}`;
    return `https://chatgpt.com/?q=${encoded}`;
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
      if (!billingConfigured) {
        setBillingError(BILLING_NOT_CONFIGURED_MESSAGE);
        return;
      }
      captureAnalyticsEvent("upgrade_cta_clicked", {
        source_surface: "dashboard",
        plan: currentPlan,
      });
      const redirectUrl = await createCheckoutAction({});
      window.location.href = redirectUrl;
    } catch (error) {
      setBillingError(getBillingErrorMessage(error));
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
    } catch (error) {
      setBillingError(getBillingErrorMessage(error));
    } finally {
      setIsManagingBilling(false);
    }
  }

  const planTag =
    currentPlan === "pro" ? (
      <span className="text-meta border border-signal text-signal px-1.5 py-0.5">Pro</span>
    ) : (
      <span className="text-meta border border-rule px-1.5 py-0.5">Free</span>
    );

  return (
    <>
      <PageHeader>
        {currentPlan === "free" ? (
          <button
            onClick={() => void handleUpgrade()}
            disabled={isUpgrading}
            className="inline-flex items-center gap-2 bg-signal text-signal-ink px-3 py-1.5 text-[12.5px] font-semibold hover:bg-signal/90 disabled:opacity-40 transition-colors"
          >
            {isUpgrading
              ? "Redirecting…"
              : billingConfigured
                ? "Upgrade to Pro →"
                : "Pro billing unavailable"}
          </button>
        ) : (
          <button
            onClick={() => void handleManageBilling()}
            disabled={isManagingBilling}
            className="inline-flex items-center gap-2 border border-rule px-3 py-1.5 text-[12.5px] font-semibold text-ink hover:border-ink disabled:opacity-40 transition-colors"
          >
            {isManagingBilling ? "Opening…" : "Manage billing"}
          </button>
        )}
        <button
          onClick={() => void handleSignOut()}
          className="text-meta hover:text-ink px-2 py-1.5 transition-colors"
        >
          Log out
        </button>
      </PageHeader>

      <main className="max-w-6xl mx-auto px-6 py-10">
        {/* Metadata strip */}
        <div className="flex flex-wrap gap-x-8 gap-y-2 text-meta mb-8 pb-4 border-b border-rule">
          <span>
            Workspace{" "}
            <span className="text-ink ml-1.5 font-mono">
              {profile.workspaceId ?? "—"}
            </span>
          </span>
          <span className="flex items-center">
            Plan <span className="ml-2">{planTag}</span>
          </span>
          <span>
            Account <span className="text-ink ml-1.5">{profile.email}</span>
          </span>
          {profile.workspaceStatus && (
            <span>
              Status <span className="text-ink ml-1.5">{profile.workspaceStatus}</span>
            </span>
          )}
        </div>

        <div className="mb-10">
          <div className="text-meta mb-3">§ Dashboard</div>
          <h1 className="display-section text-[clamp(36px,5vw,56px)]">
            Artifacts<br />&amp; workspace.
          </h1>
        </div>

        {billingError && (
          <div className="mb-8 border-l-[3px] border-error bg-error/10 px-4 py-3 text-sm">
            <span className="text-meta text-error mr-2">Error</span>
            <span className="text-ink">{billingError}</span>
          </div>
        )}

        {currentPlan === "free" && (
          <div className="mb-8 border-y border-rule py-3 flex items-center justify-between">
            <span className="text-meta">
              Active artifacts{" "}
              <span className="text-ink ml-1.5 tabular-nums">
                {activeCount} / {FREE_TIER_LIMIT}
              </span>
            </span>
            <span className="text-meta">
              Expiry <span className="text-ink ml-1.5">24h</span>
            </span>
          </div>
        )}

        {/* ─── Launch hero card ─── */}
        <section className="border border-rule mb-12 bg-surface">
          <div className="border-b border-rule px-6 py-3 flex items-center justify-between">
            <span className="text-meta">
              § {allArtifacts.length === 0 ? "First publish" : "New report"}
            </span>
            <span className="text-meta">
              Step <span className="text-ink ml-1.5">01 · Paste draft · 02 · Publish · 03 · Send URL</span>
            </span>
          </div>
          <div className="grid md:grid-cols-[1.3fr_1fr] gap-0">
            <div className="p-8 md:p-10">
              <h2 className="display-section text-[clamp(28px,4vw,44px)] mb-4">
                {allArtifacts.length === 0 ? (
                  <>
                    Publish your<br />first report.
                  </>
                ) : (
                  <>
                    Publish<br />another report.
                  </>
                )}
              </h2>
              <p className="text-[15.5px] text-graphite-strong leading-relaxed mb-7 max-w-sm">
                We&apos;ve opened Claude with your API key pre-filled. Paste
                your draft, Claude wraps it in HTML and publishes it to a
                shareable URL. You get the link back in seconds.
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <a
                  href={buildLaunchUrl("claude")}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    captureAnalyticsEvent("launch_agent_clicked", {
                      source_surface: "dashboard",
                      agent: "claude",
                      has_key: newApiKey !== null,
                    })
                  }
                  className="group inline-flex items-center gap-2.5 bg-signal text-signal-ink px-5 py-3 text-sm font-semibold hover:bg-signal/90 transition-colors"
                >
                  Launch in Claude
                  <span aria-hidden="true" className="transition-transform group-hover:translate-x-1">
                    →
                  </span>
                </a>
                <a
                  href={buildLaunchUrl("chatgpt")}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    captureAnalyticsEvent("launch_agent_clicked", {
                      source_surface: "dashboard",
                      agent: "chatgpt",
                      has_key: newApiKey !== null,
                    })
                  }
                  className="text-sm font-semibold text-ink border-b border-ink hover:text-signal hover:border-signal transition-colors pb-0.5"
                >
                  Launch in ChatGPT
                </a>
                <button
                  onClick={() => void handleCopyLaunchPrompt()}
                  className="text-meta hover:text-ink transition-colors"
                >
                  {copiedPrompt ? "copied" : "or copy prompt"}
                </button>
              </div>
              {isGeneratingKey && !newApiKey && (
                <div className="mt-6 flex items-center gap-2 text-meta">
                  <span aria-hidden="true" className="inline-block h-1.5 w-1.5 bg-signal animate-blink" />
                  Provisioning your API key…
                </div>
              )}
            </div>

            <div className="p-6 md:p-7 bg-surface-2 border-t md:border-t-0 md:border-l border-rule">
              <div className="text-meta mb-3">The prompt Claude receives</div>
              <pre className="font-mono text-[12px] leading-[1.7] text-graphite-strong overflow-x-auto max-h-56 whitespace-pre-wrap">
{`I want to publish a document as a
shareable web page so I can send a
link to my client or team.

POST ${SITE_URL}/v1/artifacts
Authorization: Bearer ${newApiKey ? newApiKey.slice(0, 12) + "…" : "(your key)"}
Content-Type: text/html

(your draft, wrapped in HTML)

→ returns { "url": "..." }`}
              </pre>
            </div>
          </div>

          {/* Key strip — shown only when a fresh key is displayable */}
          {newApiKey && (
            <div className="border-t border-rule px-6 py-4">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-meta">
                  Your API key{" "}
                  <span className="text-warning ml-1.5">Shown once · copy it now</span>
                </span>
                <code className="flex-1 min-w-0 truncate font-mono text-[13px] text-ink border border-rule bg-paper px-3 py-2">
                  {newApiKey}
                </code>
                <button
                  onClick={() => void handleCopyKey()}
                  className="text-meta hover:text-ink transition-colors"
                >
                  {copiedKey ? "copied" : "copy key"}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Workspace key + Quick start */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-0 border border-rule mb-12">
          {/* Workspace key */}
          <div className="p-6 border-b md:border-b-0 md:border-r border-rule">
            <div className="flex items-center justify-between mb-5">
              <span className="text-meta">Workspace key</span>
              {hasPersistedApiKey && (
                <StatusPill kind="live">Active</StatusPill>
              )}
            </div>

            {hasVisibleApiKey ? (
              <div className="space-y-4">
                <div className="border-l-[3px] border-warning bg-warning/10 px-4 py-3 text-[13.5px]">
                  <span className="text-meta text-warning mr-2">Warning</span>
                  <span className="text-ink">
                    Copy this key now — it won&apos;t be shown again.
                  </span>
                </div>
                <div className="relative border border-rule bg-surface-2 p-3.5">
                  <code className="block text-[13px] font-mono text-ink break-all pr-20 leading-relaxed">
                    {newApiKey}
                  </code>
                  <button
                    onClick={() => void handleCopyKey()}
                    className="absolute top-2.5 right-2.5 text-meta hover:text-ink transition-colors"
                  >
                    {copiedKey ? "copied" : "copy"}
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-[14px] text-graphite-strong leading-relaxed">
                {hasPersistedApiKey
                  ? "Your workspace key is stored securely. Regenerating revokes the current key immediately. Existing artifacts stay live."
                  : "Generate a workspace key to authenticate requests, or let agents bootstrap a sandbox workspace via POST /v1/workspaces."}
              </p>
            )}

            <div className="mt-6 pt-5 border-t border-rule">
              {!hasStoredApiKey ? (
                <button
                  onClick={() => void handleGenerateKey()}
                  disabled={isGeneratingKey}
                  className="w-full bg-signal text-signal-ink px-4 py-2.5 text-sm font-semibold hover:bg-signal/90 disabled:opacity-40 transition-colors"
                >
                  {isGeneratingKey ? "Generating…" : "Generate API key →"}
                </button>
              ) : !showRegenConfirm ? (
                <button
                  onClick={() => setShowRegenConfirm(true)}
                  disabled={isGeneratingKey}
                  className="text-meta hover:text-error disabled:opacity-40 transition-colors"
                >
                  ↻ Regenerate key
                </button>
              ) : (
                <div className="border-l-[3px] border-error bg-error/10 px-4 py-3">
                  <p className="text-[13.5px] text-ink mb-3">
                    <span className="text-meta text-error mr-2">Warning</span>
                    This invalidates your current API key immediately.
                  </p>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => void handleGenerateKey()}
                      disabled={isGeneratingKey}
                      className="text-[13px] bg-error text-signal-ink px-3 py-1.5 font-semibold hover:bg-error/90 disabled:opacity-40 transition-colors"
                    >
                      {isGeneratingKey ? "Regenerating…" : "Confirm"}
                    </button>
                    <button
                      onClick={() => setShowRegenConfirm(false)}
                      className="text-meta hover:text-ink transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Quick start */}
          <div className="p-6 flex flex-col">
            <div className="text-meta mb-3">Quick start</div>
            <p className="text-[14px] text-graphite-strong leading-relaxed mb-4">
              Send HTML, get a live URL. Agents can call this directly.
            </p>
            <div className="border border-rule bg-surface-2 px-3.5 py-3 overflow-x-auto mt-auto">
              <code className="block text-[12px] font-mono text-ink whitespace-pre-wrap break-all leading-relaxed">
                curl -X POST {SITE_URL}/v1/artifacts -H &quot;Authorization: Bearer{" "}
                {newApiKey ? (
                  <span className="text-signal">{newApiKey}</span>
                ) : (
                  <span className="text-graphite">your_artifact_api_key</span>
                )}
                &quot; -H &quot;Content-Type: text/html&quot; -d &apos;&lt;h1&gt;Hello!&lt;/h1&gt;&apos;
              </code>
            </div>
            <button
              onClick={() => {
                const apiKey = newApiKey ?? "your_artifact_api_key";
                const cmd = `# ${SITE_LABEL} — Publish HTML to a live public URL
# Docs: ${APP_ORIGIN}/docs
# Full API skill reference (plain text): ${APP_ORIGIN}/skill.md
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
# - Fetch ${APP_ORIGIN}/skill.md for the complete API reference as plain text.

curl -X POST ${SITE_URL}/v1/artifacts \\
  -H "Authorization: Bearer ${apiKey}" \\
  -H "Content-Type: text/html" \\
  -d '<html><body><h1>Hello World</h1></body></html>'`;
                void navigator.clipboard.writeText(cmd).then(() => {
                  setCopiedCmd(true);
                  setTimeout(() => setCopiedCmd(false), 2000);
                });
              }}
              className="mt-3 w-full border border-rule text-ink px-4 py-2.5 text-sm font-semibold hover:border-ink transition-colors"
            >
              {copiedCmd ? "Copied →" : "Copy prompt"}
            </button>
          </div>
        </div>

        {/* Artifacts table */}
        <div>
          <div className="flex items-center justify-between mb-5 gap-4">
            <div className="flex items-baseline gap-5">
              <h2 className="font-display text-[22px] font-extrabold uppercase tracking-tight">
                Your Artifacts
              </h2>
              <span className="text-meta">
                Count <span className="text-ink ml-1.5 tabular-nums">{allArtifacts.length}</span>
              </span>
            </div>
            {allArtifacts.length > 0 && (
              <input
                type="text"
                placeholder="Search artifacts…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="text-[13.5px] px-3 py-2 bg-paper border border-rule text-ink placeholder:text-graphite focus:outline-none focus:border-signal w-56 font-sans"
              />
            )}
          </div>

          {allArtifacts.length === 0 ? (
            <div className="border border-rule p-10 text-center">
              <h3 className="font-display text-[22px] font-extrabold uppercase tracking-tight mb-3">
                No artifacts yet.
              </h3>
              <p className="text-graphite-strong text-[14.5px] leading-relaxed mb-5 max-w-md mx-auto">
                Deploy your first artifact via the API. Send HTML in a single
                request and get back a live public URL.
              </p>
              <a
                href="/docs"
                className="inline-block text-sm font-semibold text-ink border-b border-ink hover:text-signal hover:border-signal transition-colors pb-0.5"
              >
                Read the docs →
              </a>
            </div>
          ) : (
            <>
              {/* Table view — desktop */}
              <div className="hidden md:block border border-rule overflow-x-auto">
                <table className="w-full table-fixed">
                  <colgroup>
                    <col className="w-[22%]" />
                    <col className="w-[38%]" />
                    <col className="w-[8%]" />
                    <col className="w-[12%]" />
                    <col className="w-[10%]" />
                    <col className="w-[10%]" />
                  </colgroup>
                  <thead>
                    <tr className="border-b border-rule text-left">
                      <th className="px-4 py-3">
                        <button
                          onClick={() => toggleSort("name")}
                          className="text-meta hover:text-ink transition-colors"
                        >
                          Name {sortBy === "name" ? (sortDir === "asc" ? "↑" : "↓") : ""}
                        </button>
                      </th>
                      <th className="px-4 py-3 text-meta">URL</th>
                      <th className="px-4 py-3">
                        <button
                          onClick={() => toggleSort("views")}
                          className="text-meta hover:text-ink transition-colors"
                        >
                          Views {sortBy === "views" ? (sortDir === "asc" ? "↑" : "↓") : ""}
                        </button>
                      </th>
                      <th className="px-4 py-3">
                        <button
                          onClick={() => toggleSort("created")}
                          className="text-meta hover:text-ink transition-colors"
                        >
                          Created {sortBy === "created" ? (sortDir === "asc" ? "↑" : "↓") : ""}
                        </button>
                      </th>
                      <th className="px-4 py-3 text-meta">Status</th>
                      <th className="px-4 py-3 text-meta text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {sortedArtifacts.map((artifact) => {
                      const expired = isExpired(artifact.expiresAt);
                      return (
                        <tr
                          key={artifact.artifactId}
                          className={`border-b border-rule last:border-0 hover:bg-surface transition-colors ${expired ? "opacity-60" : ""}`}
                        >
                          <td className="px-4 py-4 text-[14px] text-ink">
                            {artifact.title ? (
                              <span className="font-medium">{artifact.title}</span>
                            ) : (
                              <span className="font-mono text-graphite-strong text-[13px]">
                                {artifact.artifactId}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-4 overflow-hidden">
                            <div className="flex items-center gap-3 min-w-0">
                              <button
                                onClick={() => void handleCopyUrl(artifact.url, artifact.artifactId)}
                                className="flex-shrink-0 text-meta hover:text-ink transition-colors"
                              >
                                {copiedId === artifact.artifactId ? "copied" : "copy"}
                              </button>
                              <a
                                href={artifact.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[13.5px] text-ink truncate underline decoration-dotted underline-offset-4 hover:text-signal block min-w-0"
                                title={artifact.url}
                              >
                                {artifact.url}
                              </a>
                            </div>
                          </td>
                          <td className="px-4 py-4 text-[13.5px] text-graphite-strong">
                            {artifact.viewCount ?? 0}
                          </td>
                          <td className="px-4 py-4 text-[12.5px] text-graphite">
                            {formatDate(artifact.createdAt)}
                          </td>
                          <td className="px-4 py-4">
                            {expired ? (
                              <StatusPill kind="expired">Expired</StatusPill>
                            ) : (
                              <StatusPill kind="live">Live</StatusPill>
                            )}
                          </td>
                          <td className="px-4 py-4 text-right">
                            {deleteConfirmId === artifact.artifactId ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  onClick={() => void handleDelete(artifact.artifactId)}
                                  disabled={isDeleting}
                                  className="text-[12px] bg-error text-signal-ink px-2 py-1 font-semibold hover:bg-error/90 disabled:opacity-40"
                                >
                                  Confirm
                                </button>
                                <button
                                  onClick={() => setDeleteConfirmId(null)}
                                  className="text-meta hover:text-ink"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setDeleteConfirmId(artifact.artifactId)}
                                className="text-meta text-error hover:text-error/80"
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

              {/* Card view — mobile */}
              <div className="md:hidden space-y-0 border border-rule divide-y divide-rule">
                {sortedArtifacts.map((artifact) => {
                  const expired = isExpired(artifact.expiresAt);
                  return (
                    <div
                      key={artifact.artifactId}
                      className={`p-4 space-y-3 ${expired ? "opacity-60" : ""}`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[14px] text-ink truncate">
                          {artifact.title ? (
                            <span className="font-medium">{artifact.title}</span>
                          ) : (
                            <span className="font-mono text-graphite-strong text-[13px]">
                              {artifact.artifactId}
                            </span>
                          )}
                        </span>
                        {expired ? (
                          <StatusPill kind="expired">Expired</StatusPill>
                        ) : (
                          <StatusPill kind="live">Live</StatusPill>
                        )}
                      </div>
                      <div className="flex items-center gap-3 min-w-0">
                        <a
                          href={artifact.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[13px] text-ink truncate underline decoration-dotted underline-offset-4 hover:text-signal"
                        >
                          {artifact.url}
                        </a>
                        <button
                          onClick={() => void handleCopyUrl(artifact.url, artifact.artifactId)}
                          className="flex-shrink-0 text-meta hover:text-ink transition-colors"
                        >
                          {copiedId === artifact.artifactId ? "copied" : "copy"}
                        </button>
                      </div>
                      <div className="flex items-center justify-between text-meta">
                        <div className="flex items-center gap-4">
                          <span>
                            Views <span className="text-ink ml-1 tabular-nums">{artifact.viewCount ?? 0}</span>
                          </span>
                          <span className="text-graphite">{formatDate(artifact.createdAt)}</span>
                        </div>
                        {deleteConfirmId === artifact.artifactId ? (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => void handleDelete(artifact.artifactId)}
                              disabled={isDeleting}
                              className="text-[12px] bg-error text-signal-ink px-2 py-1 font-semibold"
                            >
                              Confirm
                            </button>
                            <button
                              onClick={() => setDeleteConfirmId(null)}
                              className="hover:text-ink"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setDeleteConfirmId(artifact.artifactId)}
                            className="text-error hover:text-error/80"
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

          {/* ─── MCP connectors pointer ─── */}
          <div className="mt-14 border-t border-rule pt-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h3 className="display-section text-[20px] leading-tight mb-1">
                  Connect an AI assistant.
                </h3>
                <p className="text-graphite-strong text-[14px] max-w-md">
                  Add The Artifact as a custom connector in Claude or ChatGPT so
                  it can publish to this workspace directly — no key pasting.
                </p>
              </div>
              <Link
                href="/dashboard/connectors"
                className="inline-flex items-center gap-2 border border-rule bg-paper text-ink px-4 py-2.5 text-sm font-semibold hover:bg-surface transition-colors shrink-0"
              >
                Manage connectors
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
