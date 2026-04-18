import type { ActionCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import { hashToken } from "../_lib/mcpTokenUtils";
import type { Id } from "../_generated/dataModel";

/**
 * Shape of a successfully authenticated MCP request. Mirrors the fields of
 * the REST API's AuthContext (see convex/http.ts) that tool handlers need
 * when delegating to internal artifact mutations.
 */
export interface McpAuthContext {
  tokenDbId: Id<"mcpTokens">;
  tokenHash: string;
  userId: Id<"users">;
  workspaceDbId: Id<"workspaces">;
  workspaceId: string;
  workspaceStatus: "unclaimed" | "active";
  plan: "sandbox" | "free" | "pro";
  clientId: string;
  scopes: string[];
  audience: string;
}

export interface AuthFailure {
  reason: "missing" | "malformed" | "unknown_token" | "expired" | "revoked";
}

export type McpAuthResult =
  | { ok: true; auth: McpAuthContext }
  | { ok: false; failure: AuthFailure };

export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  if (!authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

/**
 * Look up an MCP bearer token and resolve it to auth context. Returns a
 * discriminated result so callers can distinguish missing/malformed/unknown/
 * expired/revoked for correct WWW-Authenticate responses.
 */
export async function authenticateMcpToken(
  ctx: ActionCtx,
  authHeader: string | undefined,
): Promise<McpAuthResult> {
  if (authHeader === undefined) {
    return { ok: false, failure: { reason: "missing" } };
  }
  const token = extractBearerToken(authHeader);
  if (token === null) {
    return { ok: false, failure: { reason: "malformed" } };
  }

  const tokenHash = await hashToken(token);
  const row = await ctx.runQuery(internal.mcp.tokens.getTokenByHash, {
    tokenHash,
  });
  if (!row) {
    return { ok: false, failure: { reason: "unknown_token" } };
  }
  if (row.revokedAt !== undefined) {
    return { ok: false, failure: { reason: "revoked" } };
  }
  if (row.expiresAt <= Date.now()) {
    return { ok: false, failure: { reason: "expired" } };
  }

  const workspace = await ctx.runQuery(
    internal.workspaces.getWorkspaceByDbId,
    { workspaceDbId: row.workspaceId },
  );
  if (!workspace) {
    return { ok: false, failure: { reason: "unknown_token" } };
  }

  // Touch lastUsedAt (fire-and-forget — don't block request on this).
  await ctx.runMutation(internal.mcp.tokens.touchToken, {
    tokenDbId: row._id,
  });

  return {
    ok: true,
    auth: {
      tokenDbId: row._id,
      tokenHash,
      userId: row.userId,
      workspaceDbId: workspace._id,
      workspaceId: workspace.workspaceId,
      workspaceStatus: workspace.status,
      plan: workspace.plan,
      clientId: row.clientId,
      scopes: row.scopes,
      audience: row.audience,
    },
  };
}

/**
 * Build the WWW-Authenticate header for a 401 response, per RFC 9728.
 * The resource_metadata param tells the MCP client where to find our
 * protected-resource metadata (which in turn points at the auth server).
 */
export function buildWwwAuthenticateHeader(
  resourceMetadataUrl: string,
  errorDescription?: string,
): string {
  const parts = [`Bearer resource_metadata="${resourceMetadataUrl}"`];
  if (errorDescription) {
    parts.push(`error="invalid_token"`);
    parts.push(`error_description="${errorDescription.replace(/"/g, "'")}"`);
  }
  return parts.join(", ");
}
