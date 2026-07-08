"use client";

import Link from "next/link";
import { useState } from "react";
import { captureAnalyticsEvent } from "@/lib/analytics/client";
import { SITE_LABEL } from "@/lib/site";

const API_SITE_URL = (
  process.env.NEXT_PUBLIC_CONVEX_SITE_URL ?? "https://your-site.convex.site"
).replace(/\/$/, "");
const EXAMPLE_SITE_URL = "https://<your-deployment>.convex.site";

const API_SITE_URL_IS_CONFIGURED = !API_SITE_URL.includes("your-site.convex.site");

type CreatedPersonalKey = {
  workspaceId: string;
  apiKey: string;
  claimUrl?: string;
  workspaceStatus: "active";
  plan: "free";
  keyType: "workspace";
};

type AnonymousKeyStarterProps = {
  sourceSurface: "landing" | "dashboard_public";
  className?: string;
  compact?: boolean;
};

export function buildNoLoginPublishCommand(
  apiKey: string | null,
  siteUrl = EXAMPLE_SITE_URL,
) {
  return `curl -X POST ${siteUrl}/v1/artifacts \\
  -H "Authorization: Bearer ${apiKey ?? "your_artifact_api_key"}" \\
  -H "Content-Type: text/html" \\
  -d '<html><body><h1>Hello from ${SITE_LABEL}</h1></body></html>'`;
}

export function AnonymousKeyStarter({
  sourceSurface,
  className,
  compact = false,
}: AnonymousKeyStarterProps) {
  const [createdKey, setCreatedKey] = useState<CreatedPersonalKey | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedClaimUrl, setCopiedClaimUrl] = useState(false);
  const [copiedCommand, setCopiedCommand] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const publishCommand = buildNoLoginPublishCommand(
    createdKey?.apiKey ?? null,
    createdKey ? API_SITE_URL : EXAMPLE_SITE_URL,
  );

  async function copyText(text: string, setter: (value: boolean) => void) {
    try {
      await navigator.clipboard.writeText(text);
      setter(true);
      setTimeout(() => setter(false), 1800);
    } catch {
      /* ignore */
    }
  }

  async function handleCreateKey() {
    if (!API_SITE_URL_IS_CONFIGURED) {
      setError("Set NEXT_PUBLIC_CONVEX_SITE_URL to your Convex HTTP URL first.");
      return;
    }

    setIsCreating(true);
    setError(null);
    try {
      const response = await fetch(`${API_SITE_URL}/v1/keys`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name: "Personal workspace" }),
      });
      const result = (await response.json()) as
        | CreatedPersonalKey
        | { error?: string };

      if (!response.ok || !("apiKey" in result)) {
        throw new Error(
          "error" in result && result.error
            ? result.error
            : "Could not generate an API key.",
        );
      }

      setCreatedKey(result);
      captureAnalyticsEvent("no_login_api_key_created", {
        source_surface: sourceSurface,
        workspace_status: result.workspaceStatus,
        plan: result.plan,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not generate an API key.");
    } finally {
      setIsCreating(false);
    }
  }

  const Heading = compact ? "h3" : "h2";

  return (
    <section id="api-key" className={`border border-rule bg-surface ${className ?? ""}`}>
      <div className="flex items-center justify-between gap-4 border-b border-rule px-4 py-3">
        <span className="text-meta">No-login API key</span>
        <span className="text-meta text-graphite-strong">
          {createdKey ? "active · free" : "one click"}
        </span>
      </div>

      <div className="space-y-4 p-4">
        <div>
          <Heading
            className={
              compact
                ? "mb-2 text-lg font-semibold text-ink"
                : "display-section mb-2 text-3xl text-ink"
            }
          >
            Generate a key. Start publishing.
          </Heading>
          <p className="text-sm leading-6 text-graphite-strong">
            No account is required. This creates an active free workspace on
            your deployment and shows the key once.
          </p>
        </div>

        {createdKey ? (
          <div className="space-y-3" aria-live="polite">
            <div className="border-l-[3px] border-warning bg-warning/10 px-3 py-2 text-[13px] text-ink">
              <span className="text-meta text-warning mr-2">Shown once</span>
              Copy this key before leaving the page.
            </div>
            <code className="block break-all border border-rule bg-paper px-3 py-2 font-mono text-[12.5px] leading-6 text-ink">
              {createdKey.apiKey}
            </code>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => void copyText(createdKey.apiKey, setCopiedKey)}
                className="bg-signal px-4 py-2 text-sm font-semibold text-signal-ink transition-colors hover:bg-signal/90"
              >
                {copiedKey ? "Copied" : "Copy key"}
              </button>
              <button
                onClick={() => void copyText(publishCommand, setCopiedCommand)}
                className="border border-rule px-4 py-2 text-sm font-semibold text-ink transition-colors hover:border-ink"
              >
                {copiedCommand ? "Copied" : "Copy curl"}
              </button>
            </div>
            {createdKey.claimUrl && (
              <div className="border-t border-rule pt-3 text-[13px] leading-6 text-graphite-strong">
                <p>
                  Want account management later? Save this claim link.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <Link
                    href={createdKey.claimUrl}
                    className="font-semibold text-ink underline decoration-dotted underline-offset-4 transition-colors hover:text-signal"
                  >
                    Claim workspace
                  </Link>
                  <button
                    onClick={() =>
                      void copyText(createdKey.claimUrl!, setCopiedClaimUrl)
                    }
                    className="text-meta transition-colors hover:text-ink"
                  >
                    {copiedClaimUrl ? "copied" : "copy claim link"}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <button
            onClick={() => void handleCreateKey()}
            disabled={isCreating}
            className="w-full bg-signal px-4 py-3 text-sm font-semibold text-signal-ink transition-colors hover:bg-signal/90 disabled:opacity-45"
          >
            {isCreating ? "Generating..." : "Generate API key"}
          </button>
        )}

        {error && (
          <p className="border-l-[3px] border-error bg-error/10 px-3 py-2 text-sm text-ink">
            {error}
          </p>
        )}

        <div className="border border-rule bg-surface-2">
          <div className="flex items-center justify-between border-b border-rule px-3 py-2">
            <span className="font-mono text-xs text-graphite">POST /v1/artifacts</span>
            {!createdKey && (
              <Link
                href="/docs"
                className="text-xs font-semibold text-ink transition-colors hover:text-signal"
              >
                docs
              </Link>
            )}
          </div>
          <pre className="max-w-full overflow-x-auto px-3 py-3 font-mono text-[12px] leading-6 text-ink">
            {publishCommand}
          </pre>
        </div>
      </div>
    </section>
  );
}
