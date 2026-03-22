import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { eventTypeValidator } from "./schema";

/**
 * Track an event. Internal only — called from other Convex functions.
 * Supports all event types defined in the schema.
 *
 * After inserting the event into the database, schedules a non-blocking
 * action to forward the event to PostHog for analytics.
 */
export const trackEvent = internalMutation({
  args: {
    type: eventTypeValidator,
    userId: v.optional(v.id("users")),
    artifactId: v.optional(v.string()),
    actorId: v.optional(v.string()),
    forwardToPostHog: v.optional(v.boolean()),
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

    if (args.forwardToPostHog ?? true) {
      await ctx.scheduler.runAfter(0, internal.posthog.forwardEventToPostHog, {
        type: args.type,
        userId: args.userId,
        artifactId: args.artifactId,
        actorId: args.actorId,
        metadata: args.metadata,
        timestamp: args.timestamp,
      });
    }

    return eventId;
  },
});
