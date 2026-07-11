import { v } from "convex/values";
import { internalMutation, internalQuery } from "../_generated/server";

/**
 * MCP token + OAuth-code + client-registration mutations/queries.
 * All table writes for the OAuth adapter flow through this module so the
 * HTTP layer stays slim and the auth surface is easy to audit in one place.
 */

// --- Tokens -----------------------------------------------------------------

export const getTokenByHash = internalQuery({
  args: { tokenHash: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("mcpTokens")
      .withIndex("by_tokenHash", (q) => q.eq("tokenHash", args.tokenHash))
      .unique();
  },
});

export const getTokenById = internalQuery({
  args: { tokenDbId: v.id("mcpTokens") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.tokenDbId);
  },
});

export const touchToken = internalMutation({
  args: { tokenDbId: v.id("mcpTokens") },
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.tokenDbId);
    if (!row) return;
    await ctx.db.patch(args.tokenDbId, { lastUsedAt: Date.now() });
  },
});

export const insertToken = internalMutation({
  args: {
    tokenHash: v.string(),
    userId: v.id("users"),
    workspaceId: v.id("workspaces"),
    clientId: v.string(),
    scopes: v.array(v.string()),
    audience: v.string(),
    expiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    const id = await ctx.db.insert("mcpTokens", {
      tokenHash: args.tokenHash,
      userId: args.userId,
      workspaceId: args.workspaceId,
      clientId: args.clientId,
      scopes: args.scopes,
      audience: args.audience,
      createdAt: Date.now(),
      expiresAt: args.expiresAt,
    });
    return id;
  },
});

export const revokeToken = internalMutation({
  args: { tokenDbId: v.id("mcpTokens") },
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.tokenDbId);
    if (!row || row.revokedAt !== undefined) return;
    await ctx.db.patch(args.tokenDbId, { revokedAt: Date.now() });
  },
});

export const revokeTokenByHash = internalMutation({
  args: { tokenHash: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("mcpTokens")
      .withIndex("by_tokenHash", (q) => q.eq("tokenHash", args.tokenHash))
      .unique();
    if (!row || row.revokedAt !== undefined) return;
    await ctx.db.patch(row._id, { revokedAt: Date.now() });
  },
});

export const listTokensForUser = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("mcpTokens")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .collect();
    return rows.map((r) => ({
      _id: r._id,
      clientId: r.clientId,
      scopes: r.scopes,
      createdAt: r.createdAt,
      expiresAt: r.expiresAt,
      revokedAt: r.revokedAt,
      lastUsedAt: r.lastUsedAt,
      workspaceId: r.workspaceId,
    }));
  },
});

// --- OAuth clients ----------------------------------------------------------

export const getClientById = internalQuery({
  args: { clientId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("oauthClients")
      .withIndex("by_clientId", (q) => q.eq("clientId", args.clientId))
      .unique();
  },
});

export const insertClient = internalMutation({
  args: {
    clientId: v.string(),
    clientName: v.optional(v.string()),
    redirectUris: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("oauthClients", {
      clientId: args.clientId,
      clientName: args.clientName,
      redirectUris: args.redirectUris,
      createdAt: Date.now(),
    });
  },
});

// --- OAuth authorization codes ---------------------------------------------

export const insertCode = internalMutation({
  args: {
    codeHash: v.string(),
    clientId: v.string(),
    userId: v.id("users"),
    workspaceId: v.id("workspaces"),
    redirectUri: v.string(),
    codeChallenge: v.string(),
    codeChallengeMethod: v.literal("S256"),
    audience: v.string(),
    scopes: v.array(v.string()),
    expiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("oauthCodes", args);
  },
});

export const getCodeByHash = internalQuery({
  args: { codeHash: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("oauthCodes")
      .withIndex("by_codeHash", (q) => q.eq("codeHash", args.codeHash))
      .unique();
  },
});

/**
 * Atomically consume an authorization code — fetch + delete in the same
 * transaction to prevent replay. Returns the code row if it existed and
 * hadn't expired, or null.
 */
export const consumeCode = internalMutation({
  args: {
    codeHash: v.string(),
    clientId: v.string(),
    redirectUri: v.string(),
    audience: v.string(),
    codeChallenge: v.string(),
  },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("oauthCodes")
      .withIndex("by_codeHash", (q) => q.eq("codeHash", args.codeHash))
      .unique();
    if (!row) return null;
    if (row.expiresAt <= Date.now()) {
      await ctx.db.delete(row._id);
      return null;
    }
    if (
      row.clientId !== args.clientId ||
      row.redirectUri !== args.redirectUri ||
      row.audience !== args.audience ||
      row.codeChallenge !== args.codeChallenge
    ) {
      return null;
    }
    await ctx.db.delete(row._id);
    return {
      clientId: row.clientId,
      userId: row.userId,
      workspaceId: row.workspaceId,
      redirectUri: row.redirectUri,
      codeChallenge: row.codeChallenge,
      codeChallengeMethod: row.codeChallengeMethod,
      audience: row.audience,
      scopes: row.scopes,
    };
  },
});
