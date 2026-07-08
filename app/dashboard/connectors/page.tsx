"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/convex/_generated/api";
import { PageHeader } from "@/components/PageHeader";
import type { Id } from "@/convex/_generated/dataModel";
import type { FunctionReturnType } from "convex/server";

type TokenRow = FunctionReturnType<typeof api.mcp.authorize.listMyTokens>[number];

const MCP_URL =
  (process.env.NEXT_PUBLIC_CONVEX_SITE_URL ?? "").replace(/\/$/, "") + "/mcp";

function formatDate(ts: number): string {
  return new Date(ts).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function tokenStatus(token: {
  revokedAt?: number;
  expiresAt: number;
}): { label: string; tone: "active" | "revoked" | "expired" } {
  if (token.revokedAt !== undefined) return { label: "Revoked", tone: "revoked" };
  if (token.expiresAt <= Date.now()) return { label: "Expired", tone: "expired" };
  return { label: "Active", tone: "active" };
}

export default function ConnectorsPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const tokens = useQuery(
    api.mcp.authorize.listMyTokens,
    isAuthenticated ? {} : "skip",
  );
  const revoke = useMutation(api.mcp.authorize.revokeMyToken);

  const [copied, setCopied] = useState(false);
  const [revokingId, setRevokingId] = useState<Id<"mcpTokens"> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/auth?redirectTo=/dashboard/connectors");
    }
  }, [isAuthenticated, isLoading, router]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(MCP_URL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Copy failed — please select the URL manually.");
    }
  }

  async function handleRevoke(tokenId: Id<"mcpTokens">) {
    if (
      !confirm(
        "Revoke this connection? The MCP client will stop working immediately.",
      )
    ) {
      return;
    }
    setError(null);
    setRevokingId(tokenId);
    try {
      await revoke({ tokenId });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Revoke failed");
    } finally {
      setRevokingId(null);
    }
  }

  if (isLoading) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-10">
        <PageHeader />
        <p className="text-graphite-strong">Loading…</p>
      </main>
    );
  }

  return (
    <main className="max-w-3xl mx-auto px-6 py-10">
      <PageHeader>
        <Link
          href="/dashboard"
          className="text-meta hover:text-ink transition-colors"
        >
          ← Back to dashboard
        </Link>
      </PageHeader>

      <h1 className="display-section text-[40px] leading-tight mb-2">
        Connect AI assistants.
      </h1>
      <p className="text-graphite-strong text-[15px] leading-relaxed mb-10 max-w-xl">
        Add The Artifact as a custom connector in Claude or ChatGPT. Once
        connected, the assistant can publish HTML pages to your workspace
        directly — no API key copy-paste required.
      </p>

      {error && (
        <div
          role="alert"
          className="mb-6 border-l-[3px] border-error bg-error/10 px-4 py-3 text-sm text-ink"
        >
          <span className="text-meta text-error mr-2">Error</span>
          {error}
        </div>
      )}

      {/* --- URL + instructions --- */}
      <section className="border border-rule bg-surface p-6 mb-10">
        <h2 className="text-meta mb-2">§ Connector URL</h2>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-6">
          <code className="flex-1 bg-paper border border-rule px-3 py-2 text-[13px] break-all select-all">
            {MCP_URL}
          </code>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="px-4 py-2 border border-rule bg-paper text-ink text-sm font-semibold hover:bg-surface transition-colors"
          >
            {copied ? "Copied ✓" : "Copy URL"}
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-6 text-[14px]">
          <div>
            <h3 className="text-ink font-semibold mb-2">Claude.ai</h3>
            <ol className="list-decimal list-inside space-y-1 text-graphite-strong">
              <li>Settings → Connectors → Add custom connector.</li>
              <li>Paste the URL above.</li>
              <li>Sign in with Google when prompted.</li>
            </ol>
            <p className="text-meta mt-3">
              Free plan: limited to 1 custom connector.
            </p>
          </div>
          <div>
            <h3 className="text-ink font-semibold mb-2">ChatGPT</h3>
            <ol className="list-decimal list-inside space-y-1 text-graphite-strong">
              <li>Enable Developer Mode (Business/Enterprise/Edu).</li>
              <li>Apps → Add → paste the URL.</li>
              <li>Complete the OAuth prompt.</li>
            </ol>
            <p className="text-meta mt-3">
              Requires a paid plan with Developer Mode.
            </p>
          </div>
        </div>
      </section>

      {/* --- Active connections --- */}
      <section>
        <h2 className="text-meta mb-3">§ Active connections</h2>
        {tokens === undefined ? (
          <p className="text-graphite-strong text-[14px]">Loading…</p>
        ) : tokens.length === 0 ? (
          <div className="border border-rule bg-surface px-6 py-10 text-center">
            <p className="text-graphite-strong text-[14px]">
              No connections yet. Add the connector URL above to Claude or
              ChatGPT to get started.
            </p>
          </div>
        ) : (
          <ul className="border border-rule divide-y divide-rule bg-surface">
            {tokens.map((token: TokenRow) => {
              const status = tokenStatus(token);
              return (
                <li
                  key={token._id}
                  className="px-6 py-4 flex items-center gap-4"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3">
                      <span className="text-ink font-semibold truncate">
                        {token.clientName ?? "Unknown client"}
                      </span>
                      <span
                        className={
                          "text-meta px-2 py-0.5 border " +
                          (status.tone === "active"
                            ? "border-signal text-signal"
                            : status.tone === "revoked"
                              ? "border-error text-error"
                              : "border-rule text-graphite-strong")
                        }
                      >
                        {status.label}
                      </span>
                    </div>
                    <p className="text-meta mt-1 truncate">
                      Client ID: {token.clientId}
                    </p>
                    <p className="text-meta mt-1">
                      Connected {formatDate(token.createdAt)}
                      {token.lastUsedAt !== undefined
                        ? ` · last used ${formatDate(token.lastUsedAt)}`
                        : " · not used yet"}
                    </p>
                  </div>
                  {status.tone === "active" ? (
                    <button
                      type="button"
                      onClick={() => void handleRevoke(token._id)}
                      disabled={revokingId === token._id}
                      className="border border-rule bg-paper text-ink px-3 py-1.5 text-sm hover:bg-surface disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      {revokingId === token._id ? "Revoking…" : "Revoke"}
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
