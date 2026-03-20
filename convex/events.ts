import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";

/**
 * Track an event. Internal only — called from other Convex functions.
 * Supports all event types defined in the schema.
 *
 * After inserting the event into the database, schedules a non-blocking
 * action to forward the event to PostHog for analytics.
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
    const eventId = await ctx.db.insert("events", {
      type: args.type,
      userId: args.userId,
      artifactId: args.artifactId,
      metadata: args.metadata,
      timestamp: args.timestamp,
    });

    // Schedule non-blocking PostHog forwarding
    await ctx.scheduler.runAfter(0, internal.posthog.forwardEventToPostHog, {
      type: args.type,
      userId: args.userId,
      artifactId: args.artifactId,
      metadata: args.metadata,
      timestamp: args.timestamp,
    });

    return eventId;
  },
});
