import { ConvexError, v } from "convex/values";
import { mutation, query } from "../_generated/server";
import {
  generateAuthorizationCode,
  hashToken,
  isValidCodeChallengeS256,
  OAUTH_CODE_TTL_MS,
  DEFAULT_SCOPE,
} from "../_lib/mcpTokenUtils";
import { getAuthUserId } from "@convex-dev/auth/server";

/**
 * Mint an OAuth authorization code for an MCP client. Called by the
 * Next.js /oauth/authorize consent page once the user has approved.
 *
 * Auth: uses Convex Auth session (getAuthUserId) — the caller must be
 * signed in. The user's `defaultWorkspaceId` is used per docs/MCP.md §10
 * decision #3 (no workspace switcher in v0).
 *
 * Spec: docs/MCP.md §5.5 step 2.
 */
/**
 * Consent-screen query: returns everything the Next.js /oauth/authorize
 * page needs to render — caller's auth state, their workspace, and the
 * registered client metadata. Called once on page load; the actual code
 * mint happens in createAuthorizationCode on the Approve click.
 */
export const getConsentInfo = query({
  args: { clientId: v.string() },
  returns: v.union(
    v.object({
      signedIn: v.literal(false),
    }),
    v.object({
      signedIn: v.literal(true),
      user: v.object({
        email: v.optional(v.string()),
        name: v.optional(v.string()),
      }),
      workspace: v.union(
        v.object({
          workspaceId: v.string(),
          name: v.optional(v.string()),
          plan: v.string(),
        }),
        v.null(),
      ),
      client: v.union(
        v.object({
          clientId: v.string(),
          clientName: v.optional(v.string()),
          redirectUris: v.array(v.string()),
        }),
        v.null(),
      ),
    }),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return { signedIn: false as const };

    const user = await ctx.db.get(userId);
    if (!user) return { signedIn: false as const };

    const workspace = user.defaultWorkspaceId
      ? await ctx.db.get(user.defaultWorkspaceId)
      : null;

    const client = await ctx.db
      .query("oauthClients")
      .withIndex("by_clientId", (q) => q.eq("clientId", args.clientId))
      .unique();

    return {
      signedIn: true as const,
      user: {
        email: user.email,
        name: user.name,
      },
      workspace: workspace
        ? {
            workspaceId: workspace.workspaceId,
            name: workspace.name,
            plan: workspace.plan,
          }
        : null,
      client: client
        ? {
            clientId: client.clientId,
            clientName: client.clientName,
            redirectUris: client.redirectUris,
          }
        : null,
    };
  },
});

/**
 * List the caller's MCP tokens (active + revoked) so the dashboard can
 * show recent connections and let the user revoke them.
 */
export const listMyTokens = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id("mcpTokens"),
      clientId: v.string(),
      clientName: v.optional(v.string()),
      scopes: v.array(v.string()),
      createdAt: v.number(),
      expiresAt: v.number(),
      revokedAt: v.optional(v.number()),
      lastUsedAt: v.optional(v.number()),
    }),
  ),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const tokens = await ctx.db
      .query("mcpTokens")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();
    // Sort newest first.
    tokens.sort((a, b) => b.createdAt - a.createdAt);

    // Lookup clientName per token.
    const results = [];
    for (const t of tokens) {
      const client = await ctx.db
        .query("oauthClients")
        .withIndex("by_clientId", (q) => q.eq("clientId", t.clientId))
        .unique();
      results.push({
        _id: t._id,
        clientId: t.clientId,
        clientName: client?.clientName,
        scopes: t.scopes,
        createdAt: t.createdAt,
        expiresAt: t.expiresAt,
        revokedAt: t.revokedAt,
        lastUsedAt: t.lastUsedAt,
      });
    }
    return results;
  },
});

/** Revoke one of the caller's own MCP tokens. */
export const revokeMyToken = mutation({
  args: { tokenId: v.id("mcpTokens") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError({
        code: "UNAUTHENTICATED",
        message: "Sign in to revoke tokens.",
      });
    }
    const row = await ctx.db.get(args.tokenId);
    if (!row) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Token not found" });
    }
    if (row.userId !== userId) {
      throw new ConvexError({ code: "FORBIDDEN", message: "Not your token" });
    }
    if (row.revokedAt === undefined) {
      await ctx.db.patch(args.tokenId, { revokedAt: Date.now() });
      await ctx.db.insert("events", {
        type: "mcp_token_revoked",
        userId,
        metadata: {
          client_id: row.clientId,
          workspace_id: row.workspaceId,
          revoked_via: "dashboard",
        },
        timestamp: Date.now(),
      });
    }
    return null;
  },
});

export const createAuthorizationCode = mutation({
  args: {
    clientId: v.string(),
    redirectUri: v.string(),
    codeChallenge: v.string(),
    codeChallengeMethod: v.literal("S256"),
    resource: v.string(),
    scope: v.optional(v.string()),
  },
  returns: v.object({
    code: v.string(),
    expiresAt: v.number(),
  }),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError({
        code: "UNAUTHENTICATED",
        message: "You must be signed in to authorize an MCP client.",
      });
    }
    const user = await ctx.db.get(userId);
    if (!user) {
      throw new ConvexError({ code: "NOT_FOUND", message: "User not found" });
    }
    const workspaceId = user.defaultWorkspaceId;
    if (!workspaceId) {
      throw new ConvexError({
        code: "NO_WORKSPACE",
        message:
          "No default workspace. Create a workspace before connecting an MCP client.",
      });
    }

    if (!isValidCodeChallengeS256(args.codeChallenge)) {
      throw new ConvexError({
        code: "INVALID_CODE_CHALLENGE",
        message:
          "code_challenge must be a 43-character base64url-encoded SHA-256 digest.",
      });
    }

    const expectedResource =
      (process.env.CONVEX_SITE_URL ?? "") + "/mcp";
    if (args.resource !== expectedResource) {
      throw new ConvexError({
        code: "INVALID_RESOURCE",
        message: `resource must be ${expectedResource}`,
      });
    }

    const client = await ctx.db
      .query("oauthClients")
      .withIndex("by_clientId", (q) => q.eq("clientId", args.clientId))
      .unique();
    if (!client) {
      throw new ConvexError({
        code: "UNKNOWN_CLIENT",
        message: "Unknown client_id. Register the client first.",
      });
    }
    if (!client.redirectUris.includes(args.redirectUri)) {
      throw new ConvexError({
        code: "INVALID_REDIRECT_URI",
        message: "redirect_uri is not registered for this client",
      });
    }

    const scopes = (args.scope ?? DEFAULT_SCOPE).split(/\s+/).filter(Boolean);
    if (scopes.some((s) => s !== DEFAULT_SCOPE)) {
      throw new ConvexError({
        code: "INVALID_SCOPE",
        message: `Unsupported scope. Only ${DEFAULT_SCOPE} is available in v0.`,
      });
    }

    const codePlain = generateAuthorizationCode();
    const codeHash = await hashToken(codePlain);
    const expiresAt = Date.now() + OAUTH_CODE_TTL_MS;

    await ctx.db.insert("oauthCodes", {
      codeHash,
      clientId: args.clientId,
      userId,
      workspaceId,
      redirectUri: args.redirectUri,
      codeChallenge: args.codeChallenge,
      codeChallengeMethod: args.codeChallengeMethod,
      audience: args.resource,
      scopes,
      expiresAt,
    });

    return { code: codePlain, expiresAt };
  },
});
