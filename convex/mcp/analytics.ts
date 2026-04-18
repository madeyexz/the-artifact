import { v } from "convex/values";
import { internalMutation } from "../_generated/server";

/**
 * Event-recorder mutations for the MCP + OAuth flow. Each mutation inserts
 * one row into the shared `events` table; the existing PostHog forwarder
 * picks them up. Kept thin — richer metadata can be layered in later.
 */

export const recordToolInvocation = internalMutation({
  args: {
    tokenDbId: v.id("mcpTokens"),
    tool: v.string(),
    isError: v.boolean(),
  },
  handler: async (ctx, args) => {
    const token = await ctx.db.get(args.tokenDbId);
    if (!token) return;
    await ctx.db.insert("events", {
      type: "mcp_tool_invoked",
      userId: token.userId,
      metadata: {
        tool: args.tool,
        is_error: args.isError,
        client_id: token.clientId,
        workspace_id: token.workspaceId,
      },
      timestamp: Date.now(),
    });
  },
});

export const recordClientRegistered = internalMutation({
  args: { clientId: v.string() },
  handler: async (ctx, args) => {
    await ctx.db.insert("events", {
      type: "mcp_oauth_client_registered",
      metadata: { client_id: args.clientId },
      timestamp: Date.now(),
    });
  },
});

export const recordTokenIssued = internalMutation({
  args: {
    userId: v.id("users"),
    workspaceId: v.id("workspaces"),
    clientId: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("events", {
      type: "mcp_token_issued",
      userId: args.userId,
      metadata: {
        client_id: args.clientId,
        workspace_id: args.workspaceId,
      },
      timestamp: Date.now(),
    });
  },
});

export const recordTokenRevoked = internalMutation({
  args: { tokenHash: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("mcpTokens")
      .withIndex("by_tokenHash", (q) => q.eq("tokenHash", args.tokenHash))
      .unique();
    await ctx.db.insert("events", {
      type: "mcp_token_revoked",
      userId: row?.userId,
      metadata: row
        ? { client_id: row.clientId, workspace_id: row.workspaceId }
        : { unknown_token: true },
      timestamp: Date.now(),
    });
  },
});
