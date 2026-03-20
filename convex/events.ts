import { v } from "convex/values";
import { internalMutation } from "./_generated/server";

/**
 * Track an event. Internal only — called from other Convex functions.
 * Supports all event types defined in the schema.
 */
export const trackEvent = internalMutation({
  args: {
    type: v.union(
      v.literal("signup_verified"),
      v.literal("api_key_issued"),
      v.literal("artifact_created"),
      v.literal("artifact_updated"),
      v.literal("artifact_viewed"),
      v.literal("paywall_hit"),
      v.literal("plan_upgraded"),
      v.literal("artifact_deleted"),
      v.literal("artifact_takedown"),
    ),
    userId: v.optional(v.id("users")),
    artifactId: v.optional(v.string()),
    metadata: v.optional(v.any()),
    timestamp: v.number(),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("events", {
      type: args.type,
      userId: args.userId,
      artifactId: args.artifactId,
      metadata: args.metadata,
      timestamp: args.timestamp,
    });
  },
});
