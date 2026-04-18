import { ConvexError, v } from "convex/values";
import { mutation } from "../_generated/server";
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
