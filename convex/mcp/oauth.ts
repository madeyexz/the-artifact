import type { Context } from "hono";
import type { ActionCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import {
  DEFAULT_SCOPE,
  MCP_TOKEN_TTL_MS,
  generateClientId,
  generateMcpToken,
  hashToken,
  isValidCodeVerifier,
  verifyPkceS256,
} from "../_lib/mcpTokenUtils";

/**
 * OAuth 2.1 adapter for the MCP server. Exposes just enough surface for
 * MCP clients (Claude.ai, ChatGPT) to discover the auth server, register,
 * exchange codes for tokens, and revoke tokens.
 *
 * Architecture (see docs/MCP.md §5):
 *   authorization_endpoint  →  Next.js /oauth/authorize (reads Convex Auth
 *                              cookie, renders consent, mints code via
 *                              internal mutation).
 *   token_endpoint          →  here (code → bearer token exchange)
 *   registration_endpoint   →  here (RFC 7591 public clients only)
 *   revocation_endpoint     →  here (RFC 7009)
 *
 * Issuer is CONVEX_SITE_URL; the auth_server metadata points at SITE_URL
 * for the user-facing authorize page and at CONVEX_SITE_URL for everything
 * else.
 */

type OauthContext = Context<{
  Bindings: {
    [Name in keyof ActionCtx]: ActionCtx[Name];
  };
}>;

function convexSiteUrl(): string {
  return process.env.CONVEX_SITE_URL || "";
}

function siteUrl(): string {
  return process.env.SITE_URL || "";
}

function mcpAudience(): string {
  return `${convexSiteUrl()}/mcp`;
}

function jsonResponse(
  body: unknown,
  status: number,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      ...extraHeaders,
    },
  });
}

function oauthError(
  error: string,
  description: string,
  status = 400,
  extraHeaders?: Record<string, string>,
): Response {
  return jsonResponse(
    { error, error_description: description },
    status,
    extraHeaders,
  );
}

function getRequestIp(c: OauthContext): string {
  return (
    c.req.header("CF-Connecting-IP") ??
    c.req.header("X-Forwarded-For")?.split(",")[0]?.trim() ??
    c.req.header("X-Real-IP") ??
    "unknown"
  );
}

function oauthRateLimitError(retryAfterMs: number): Response {
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((retryAfterMs - Date.now()) / 1000),
  );
  return oauthError(
    "temporarily_unavailable",
    "Too many OAuth requests. Try again later.",
    429,
    { "Retry-After": String(retryAfterSeconds) },
  );
}

// ---------------------------------------------------------------------------
// Protected-resource metadata (RFC 9728) — advertised from the MCP resource.
// ---------------------------------------------------------------------------

export function handleProtectedResourceMetadata(_c: OauthContext): Response {
  const body = {
    resource: `${convexSiteUrl()}/mcp`,
    authorization_servers: [convexSiteUrl()],
    bearer_methods_supported: ["header"],
    scopes_supported: [DEFAULT_SCOPE],
    resource_documentation: `${siteUrl()}/docs/mcp`,
  };
  return jsonResponse(body, 200);
}

// ---------------------------------------------------------------------------
// Authorization-server metadata (RFC 8414).
// ---------------------------------------------------------------------------

export function handleAuthorizationServerMetadata(_c: OauthContext): Response {
  const base = convexSiteUrl();
  const app = siteUrl();
  const body = {
    issuer: base,
    authorization_endpoint: `${app}/oauth/authorize`,
    token_endpoint: `${base}/oauth/token`,
    registration_endpoint: `${base}/oauth/register`,
    revocation_endpoint: `${base}/oauth/revoke`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: [DEFAULT_SCOPE],
  };
  return jsonResponse(body, 200);
}

// ---------------------------------------------------------------------------
// Dynamic Client Registration (RFC 7591).
//
// Clients POST their metadata; we mint a client_id. We only support public
// clients (token_endpoint_auth_method = "none") since MCP clients don't have
// a secure place to store secrets — PKCE is the protection.
// ---------------------------------------------------------------------------

interface DcrRequest {
  client_name?: string;
  redirect_uris: string[];
  grant_types?: string[];
  response_types?: string[];
  token_endpoint_auth_method?: string;
}

function isValidRedirectUri(uri: unknown): uri is string {
  if (typeof uri !== "string" || uri.length === 0 || uri.length > 2000) {
    return false;
  }
  try {
    const parsed = new URL(uri);
    // Only HTTPS, or loopback HTTP for local development clients.
    if (parsed.protocol === "https:") return true;
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function handleClientRegistration(
  c: OauthContext,
): Promise<Response> {
  const rateLimitResult = await c.env.runMutation(
    internal.rateLimit.consumeOauthRegisterIpRateLimit,
    { ip: getRequestIp(c) },
  );
  if (!rateLimitResult.ok) {
    return oauthRateLimitError(rateLimitResult.retryAfter!);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return oauthError("invalid_client_metadata", "Request body must be JSON");
  }
  if (typeof body !== "object" || body === null) {
    return oauthError("invalid_client_metadata", "Request body must be an object");
  }
  const req = body as Partial<DcrRequest>;

  if (!Array.isArray(req.redirect_uris) || req.redirect_uris.length === 0) {
    return oauthError(
      "invalid_redirect_uri",
      "redirect_uris is required and must be a non-empty array",
    );
  }
  if (req.redirect_uris.length > 20) {
    return oauthError("invalid_redirect_uri", "Too many redirect_uris");
  }
  for (const uri of req.redirect_uris) {
    if (!isValidRedirectUri(uri)) {
      return oauthError(
        "invalid_redirect_uri",
        `redirect_uri must be HTTPS or loopback HTTP: ${String(uri).slice(0, 120)}`,
      );
    }
  }

  const authMethod = req.token_endpoint_auth_method ?? "none";
  if (authMethod !== "none") {
    return oauthError(
      "invalid_client_metadata",
      "Only public clients (token_endpoint_auth_method='none') are supported",
    );
  }

  const clientName =
    typeof req.client_name === "string" && req.client_name.length <= 200
      ? req.client_name
      : undefined;

  const clientId = generateClientId();
  await c.env.runMutation(internal.mcp.tokens.insertClient, {
    clientId,
    clientName,
    redirectUris: req.redirect_uris,
  });

  await c.env.runMutation(internal.mcp.analytics.recordClientRegistered, {
    clientId,
  });

  return jsonResponse(
    {
      client_id: clientId,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name: clientName,
      redirect_uris: req.redirect_uris,
      grant_types: ["authorization_code"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    201,
  );
}

// ---------------------------------------------------------------------------
// Token endpoint — exchange an authorization code for a bearer token.
// ---------------------------------------------------------------------------

export async function handleTokenEndpoint(
  c: OauthContext,
): Promise<Response> {
  const rateLimitResult = await c.env.runMutation(
    internal.rateLimit.consumeOauthTokenIpRateLimit,
    { ip: getRequestIp(c) },
  );
  if (!rateLimitResult.ok) {
    return oauthRateLimitError(rateLimitResult.retryAfter!);
  }

  const contentType = c.req.header("Content-Type") ?? "";
  if (!contentType.startsWith("application/x-www-form-urlencoded")) {
    return oauthError(
      "invalid_request",
      "Content-Type must be application/x-www-form-urlencoded",
    );
  }

  let form: URLSearchParams;
  try {
    form = new URLSearchParams(await c.req.text());
  } catch {
    return oauthError("invalid_request", "Body is not valid form data");
  }

  const grantType = form.get("grant_type");
  if (grantType !== "authorization_code") {
    return oauthError(
      "unsupported_grant_type",
      `grant_type must be authorization_code (got ${grantType ?? "none"})`,
    );
  }

  const code = form.get("code");
  const clientId = form.get("client_id");
  const redirectUri = form.get("redirect_uri");
  const codeVerifier = form.get("code_verifier");
  const resource = form.get("resource");

  if (!code) return oauthError("invalid_grant", "code is required");
  if (!clientId) return oauthError("invalid_request", "client_id is required");
  if (!redirectUri) {
    return oauthError("invalid_request", "redirect_uri is required");
  }
  if (!codeVerifier) {
    return oauthError("invalid_request", "code_verifier is required (PKCE)");
  }
  if (!isValidCodeVerifier(codeVerifier)) {
    return oauthError("invalid_request", "code_verifier shape is invalid");
  }
  if (!resource) {
    return oauthError(
      "invalid_target",
      "resource parameter is required (RFC 8707)",
    );
  }
  if (resource !== mcpAudience()) {
    return oauthError("invalid_target", "resource does not match this server");
  }

  const client = await c.env.runQuery(internal.mcp.tokens.getClientById, {
    clientId,
  });
  if (!client) {
    return oauthError("invalid_client", "Unknown client_id");
  }
  if (!client.redirectUris.includes(redirectUri)) {
    return oauthError("invalid_grant", "redirect_uri not registered for client");
  }

  const codeHash = await hashToken(code);
  const storedCode = await c.env.runQuery(internal.mcp.tokens.getCodeByHash, {
    codeHash,
  });
  if (!storedCode || storedCode.expiresAt <= Date.now()) {
    return oauthError(
      "invalid_grant",
      "code is invalid, expired, or already used",
    );
  }
  if (storedCode.clientId !== clientId) {
    return oauthError("invalid_grant", "code was issued to a different client");
  }
  if (storedCode.redirectUri !== redirectUri) {
    return oauthError("invalid_grant", "redirect_uri does not match code");
  }
  if (storedCode.audience !== resource) {
    return oauthError("invalid_grant", "audience does not match code");
  }

  const ok = await verifyPkceS256(codeVerifier, storedCode.codeChallenge);
  if (!ok) {
    return oauthError("invalid_grant", "PKCE verification failed");
  }

  const consumed = await c.env.runMutation(internal.mcp.tokens.consumeCode, {
    codeHash,
    clientId,
    redirectUri,
    audience: resource,
    codeChallenge: storedCode.codeChallenge,
  });
  if (!consumed) {
    return oauthError(
      "invalid_grant",
      "code is invalid, expired, or already used",
    );
  }

  const tokenPlain = generateMcpToken();
  const tokenHash = await hashToken(tokenPlain);
  const expiresAt = Date.now() + MCP_TOKEN_TTL_MS;
  await c.env.runMutation(internal.mcp.tokens.insertToken, {
    tokenHash,
    userId: consumed.userId,
    workspaceId: consumed.workspaceId,
    clientId,
    scopes: consumed.scopes,
    audience: consumed.audience,
    expiresAt,
  });
  await c.env.runMutation(internal.mcp.analytics.recordTokenIssued, {
    userId: consumed.userId,
    workspaceId: consumed.workspaceId,
    clientId,
  });

  return jsonResponse(
    {
      access_token: tokenPlain,
      token_type: "Bearer",
      expires_in: Math.floor(MCP_TOKEN_TTL_MS / 1000),
      scope: consumed.scopes.join(" "),
    },
    200,
  );
}

// ---------------------------------------------------------------------------
// Revocation endpoint (RFC 7009).
// ---------------------------------------------------------------------------

export async function handleRevokeEndpoint(
  c: OauthContext,
): Promise<Response> {
  let form: URLSearchParams;
  try {
    form = new URLSearchParams(await c.req.text());
  } catch {
    return oauthError("invalid_request", "Body is not valid form data");
  }
  const token = form.get("token");
  if (!token) {
    return oauthError("invalid_request", "token is required");
  }
  // Per RFC 7009 §2.2, we MUST return 200 even if the token is unknown.
  const hash = await hashToken(token);
  await c.env.runMutation(internal.mcp.tokens.revokeTokenByHash, {
    tokenHash: hash,
  });
  await c.env.runMutation(internal.mcp.analytics.recordTokenRevoked, {
    tokenHash: hash,
  });
  return new Response(null, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
