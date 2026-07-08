"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/convex/_generated/api";
import { captureAnalyticsEvent } from "@/lib/analytics/client";

/**
 * OAuth 2.1 consent screen for MCP clients.
 *
 * Flow (see docs/MCP.md §5.5):
 *   1. Claude/ChatGPT redirects the user's browser here with:
 *      response_type, client_id, redirect_uri, code_challenge,
 *      code_challenge_method, scope, resource, state.
 *   2. If the user isn't signed in, we bounce through /auth with
 *      redirectTo=<full URL> so they come back post-sign-in.
 *   3. getConsentInfo hydrates the client + workspace for the UI.
 *   4. On Approve, createAuthorizationCode mints a one-time code and
 *      we redirect back to redirect_uri with ?code=&state=.
 *   5. On Deny, we redirect back with ?error=access_denied&state=.
 *
 * Validation errors (missing params, unknown client, unregistered
 * redirect_uri, resource mismatch) show an inline error instead of
 * redirecting — those could be phishing attempts.
 */

type Params = {
  responseType: string | null;
  clientId: string | null;
  redirectUri: string | null;
  codeChallenge: string | null;
  codeChallengeMethod: string | null;
  scope: string | null;
  resource: string | null;
  state: string | null;
};

function readParams(sp: URLSearchParams | null): Params {
  return {
    responseType: sp?.get("response_type") ?? null,
    clientId: sp?.get("client_id") ?? null,
    redirectUri: sp?.get("redirect_uri") ?? null,
    codeChallenge: sp?.get("code_challenge") ?? null,
    codeChallengeMethod: sp?.get("code_challenge_method") ?? null,
    scope: sp?.get("scope") ?? null,
    resource: sp?.get("resource") ?? null,
    state: sp?.get("state") ?? null,
  };
}

function validateParams(p: Params): string | null {
  if (!p.clientId) return "`client_id` is missing.";
  if (!p.redirectUri) return "`redirect_uri` is missing.";
  if (!p.codeChallenge) return "`code_challenge` is missing (PKCE is required).";
  if (p.codeChallengeMethod !== "S256") {
    return "`code_challenge_method` must be `S256`.";
  }
  if (p.responseType !== "code") {
    return "`response_type` must be `code`.";
  }
  if (!p.resource) {
    return "`resource` is missing (RFC 8707 is required — the MCP audience URL).";
  }
  return null;
}

function appendQueryParam(uri: string, params: Record<string, string>): string {
  const url = new URL(uri);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  return url.toString();
}

export default function OauthAuthorizePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();

  const params = useMemo(() => readParams(searchParams), [searchParams]);
  const paramError = useMemo(() => validateParams(params), [params]);

  const consent = useQuery(
    api.mcp.authorize.getConsentInfo,
    params.clientId ? { clientId: params.clientId } : "skip",
  );
  const createCode = useMutation(api.mcp.authorize.createAuthorizationCode);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Bounce to /auth if not signed in once we know auth status.
  useEffect(() => {
    if (authLoading) return;
    if (isAuthenticated) return;
    if (typeof window === "undefined") return;
    const redirectTo = encodeURIComponent(
      window.location.pathname + window.location.search,
    );
    router.replace(`/auth?redirectTo=${redirectTo}`);
  }, [authLoading, isAuthenticated, router]);

  async function handleApprove() {
    if (
      !params.clientId ||
      !params.redirectUri ||
      !params.codeChallenge ||
      !params.resource
    ) {
      return;
    }
    setError(null);
    setSubmitting(true);
    captureAnalyticsEvent("signup_started", {
      source_surface: "oauth_consent",
      provider: "mcp_approve",
    });
    try {
      const result = await createCode({
        clientId: params.clientId,
        redirectUri: params.redirectUri,
        codeChallenge: params.codeChallenge,
        codeChallengeMethod: "S256",
        resource: params.resource,
        scope: params.scope ?? undefined,
      });
      const back = appendQueryParam(params.redirectUri, {
        code: result.code,
        ...(params.state ? { state: params.state } : {}),
      });
      window.location.replace(back);
    } catch (err) {
      setSubmitting(false);
      const message =
        err instanceof Error ? err.message : "Authorization failed";
      setError(message);
    }
  }

  function handleDeny() {
    if (!params.redirectUri) return;
    const back = appendQueryParam(params.redirectUri, {
      error: "access_denied",
      error_description: "The user declined to authorize the MCP client.",
      ...(params.state ? { state: params.state } : {}),
    });
    window.location.replace(back);
  }

  // --- Render states ---

  if (paramError) {
    return (
      <ConsentShell>
        <ErrorPanel title="Invalid authorization request" body={paramError} />
      </ConsentShell>
    );
  }

  if (authLoading || !isAuthenticated) {
    return (
      <ConsentShell>
        <p className="text-graphite-strong text-[15px]">Checking sign-in…</p>
      </ConsentShell>
    );
  }

  if (consent === undefined) {
    return (
      <ConsentShell>
        <p className="text-graphite-strong text-[15px]">Loading…</p>
      </ConsentShell>
    );
  }

  if (!consent.signedIn) {
    // Middleware should have bounced us, but as a safety net:
    return (
      <ConsentShell>
        <p className="text-graphite-strong text-[15px]">
          Please{" "}
          <Link href="/auth" className="underline text-ink">
            sign in
          </Link>{" "}
          to continue.
        </p>
      </ConsentShell>
    );
  }

  if (!consent.client) {
    return (
      <ConsentShell>
        <ErrorPanel
          title="Unknown client"
          body="The MCP client requesting access isn't registered. Ask the client to re-register via /oauth/register."
        />
      </ConsentShell>
    );
  }

  if (
    params.redirectUri &&
    !consent.client.redirectUris.includes(params.redirectUri)
  ) {
    return (
      <ConsentShell>
        <ErrorPanel
          title="Redirect URI mismatch"
          body={`The redirect_uri "${params.redirectUri}" is not registered for this client.`}
        />
      </ConsentShell>
    );
  }

  if (!consent.workspace) {
    return (
      <ConsentShell>
        <ErrorPanel
          title="No workspace yet"
          body={
            <>
              You need a workspace in The Artifact before you can connect an
              MCP client. Open the{" "}
              <Link href="/dashboard" className="underline text-ink">
                dashboard
              </Link>{" "}
              to create one, then come back.
            </>
          }
        />
      </ConsentShell>
    );
  }

  const clientName = consent.client.clientName ?? "This MCP client";
  const workspaceLabel =
    consent.workspace.name ?? consent.workspace.workspaceId;

  return (
    <ConsentShell>
      <h1 className="display-section text-[36px] leading-none mb-2">
        Connect to The Artifact.
      </h1>
      <p className="text-graphite-strong text-[15px] leading-relaxed mb-6 max-w-md">
        <span className="text-ink">{clientName}</span> is requesting access to
        create, read, update, and delete pages in your workspace{" "}
        <span className="text-ink">{workspaceLabel}</span>.
      </p>

      <ul className="border border-rule divide-y divide-rule mb-8 text-[14px]">
        <li className="flex items-start gap-3 px-4 py-3">
          <span className="text-signal shrink-0">✓</span>
          <span>
            Publish new HTML pages under this workspace
            {consent.workspace.plan === "free" ? " (free-tier limits apply)" : ""}
            .
          </span>
        </li>
        <li className="flex items-start gap-3 px-4 py-3">
          <span className="text-signal shrink-0">✓</span>
          <span>List, update, and delete existing pages in this workspace.</span>
        </li>
        <li className="flex items-start gap-3 px-4 py-3">
          <span className="text-graphite-strong shrink-0">✗</span>
          <span>
            <span className="text-ink">No access</span> to your billing,
            account, API keys, or other workspaces.
          </span>
        </li>
      </ul>

      {error && (
        <div
          role="alert"
          className="mb-5 border-l-[3px] border-error bg-error/10 px-4 py-3 text-sm text-ink"
        >
          <span className="text-meta text-error mr-2">Error</span>
          {error}
        </div>
      )}

      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => void handleApprove()}
          disabled={submitting}
          className="flex-1 bg-signal text-signal-ink py-3 px-4 text-sm font-semibold hover:bg-signal/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          {submitting ? "Authorizing…" : "Approve"}
        </button>
        <button
          type="button"
          onClick={handleDeny}
          disabled={submitting}
          className="flex-1 border border-rule bg-paper text-ink py-3 px-4 text-sm font-semibold hover:bg-surface disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          Deny
        </button>
      </div>

      <p className="mt-6 text-meta">
        You can revoke this connection any time from the{" "}
        <Link href="/dashboard" className="underline text-ink">
          dashboard
        </Link>
        .
      </p>
    </ConsentShell>
  );
}

function ConsentShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen flex items-center justify-center px-6">
      <div className="max-w-md w-full">
        <div className="flex items-center justify-between text-meta mb-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 hover:text-ink transition-colors"
          >
            <span
              aria-hidden="true"
              className="relative inline-block h-3 w-3 bg-signal"
            >
              <span className="absolute inset-[2px] bg-paper" />
            </span>
            <span>The Artifact</span>
          </Link>
          <span>§ Authorize</span>
        </div>
        <div className="border border-rule bg-surface p-8">{children}</div>
      </div>
    </main>
  );
}

function ErrorPanel({
  title,
  body,
}: {
  title: string;
  body: React.ReactNode;
}) {
  return (
    <>
      <h1 className="display-section text-[28px] leading-tight mb-3">
        {title}
      </h1>
      <p className="text-graphite-strong text-[15px] leading-relaxed">{body}</p>
    </>
  );
}
