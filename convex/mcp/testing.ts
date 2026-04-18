import { v } from "convex/values";
import { internalMutation } from "../_generated/server";
import {
  DEFAULT_SCOPE,
  MCP_TOKEN_TTL_MS,
  generateMcpToken,
  hashToken,
} from "../_lib/mcpTokenUtils";

/**
 * Admin-only helper that seeds a disposable MCP token for end-to-end
 * testing. Bypasses the OAuth flow — callers provide an email and the
 * mutation ensures a user + workspace + token exist, returning the
 * plaintext bearer.
 *
 * Callers MUST gate this behind ADMIN_SECRET at the HTTP layer (see
 * http.ts POST /admin/mcp/seed-test-token). The plaintext token is
 * returned once here and never stored in the clear.
 */
export const seedTestToken = internalMutation({
  args: {
    email: v.string(),
    clientName: v.optional(v.string()),
    plan: v.optional(v.union(v.literal("free"), v.literal("pro"))),
    audience: v.string(),
  },
  returns: v.object({
    accessToken: v.string(),
    userId: v.id("users"),
    workspaceId: v.id("workspaces"),
    clientId: v.string(),
    tokenId: v.id("mcpTokens"),
  }),
  handler: async (ctx, args) => {
    const plan = args.plan ?? "pro";
    const now = Date.now();

    // Reuse an existing user row if we've seeded this email before.
    let user = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", args.email))
      .unique();
    let userId = user?._id;
    if (!user) {
      userId = await ctx.db.insert("users", {
        email: args.email,
        plan,
        createdAt: now,
        updatedAt: now,
      });
      user = await ctx.db.get(userId);
    }
    if (!user || !userId) {
      throw new Error("Failed to ensure test user");
    }

    // Reuse the default workspace if one is set, else create a fresh one.
    let workspaceId = user.defaultWorkspaceId;
    if (!workspaceId) {
      workspaceId = await ctx.db.insert("workspaces", {
        workspaceId: `ws_e2e_${now}`,
        name: "E2E Test Workspace",
        status: "active",
        ownerUserId: userId,
        plan,
        createdAt: now,
        updatedAt: now,
      });
      await ctx.db.patch(userId, { defaultWorkspaceId: workspaceId });
    }

    // Register a fresh OAuth client — each seed gets its own so revocations
    // during one E2E run don't bleed into the next.
    const clientId = `mcp_client_e2e_${now.toString(16)}`;
    await ctx.db.insert("oauthClients", {
      clientId,
      clientName: args.clientName ?? "E2E Smoke Test",
      redirectUris: ["http://localhost:3000/e2e-callback"],
      createdAt: now,
    });

    const tokenPlain = generateMcpToken();
    const tokenHash = await hashToken(tokenPlain);
    const tokenId = await ctx.db.insert("mcpTokens", {
      tokenHash,
      userId,
      workspaceId,
      clientId,
      scopes: [DEFAULT_SCOPE],
      audience: args.audience,
      createdAt: now,
      expiresAt: now + MCP_TOKEN_TTL_MS,
    });

    return {
      accessToken: tokenPlain,
      userId,
      workspaceId,
      clientId,
      tokenId,
    };
  },
});
