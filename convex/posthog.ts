import { v } from "convex/values";
import { internalAction } from "./_generated/server";

/**
 * PostHog event forwarding via the Capture API.
 *
 * Uses fetch() (available in the default Convex runtime) to POST events
 * to PostHog's /capture endpoint. No "use node" directive needed.
 *
 * If POSTHOG_API_KEY env var is not set, the action is a no-op.
 */
export const forwardEventToPostHog = internalAction({
  args: {
    type: v.string(),
    userId: v.optional(v.string()),
    artifactId: v.optional(v.string()),
    metadata: v.optional(v.any()),
    timestamp: v.number(),
  },
  handler: async (_ctx, args) => {
    const apiKey = process.env.POSTHOG_API_KEY;
    if (!apiKey) {
      // No API key configured — silently skip
      return;
    }

    // Use userId as distinctId, fallback to "anonymous" for events without a user
    const distinctId = args.userId ?? "anonymous";

    const properties: Record<string, unknown> = {};
    if (args.artifactId) {
      properties.artifactId = args.artifactId;
    }
    if (args.metadata) {
      properties.metadata = args.metadata;
    }

    const body = JSON.stringify({
      api_key: apiKey,
      event: args.type,
      distinct_id: distinctId,
      properties,
      timestamp: new Date(args.timestamp).toISOString(),
    });

    try {
      await fetch("https://us.i.posthog.com/capture/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
    } catch {
      // Silently swallow fetch errors — analytics should never break the app
    }
  },
});
