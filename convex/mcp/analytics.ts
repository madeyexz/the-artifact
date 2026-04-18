import { v } from "convex/values";
import { internalMutation } from "../_generated/server";

/**
 * Records an mcp_tool_invoked event into the shared events table. Fires
 * into PostHog via the existing forwarder. Kept thin — richer metadata
 * (tool args, latency) can be added later when it proves useful.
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
