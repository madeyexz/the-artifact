"use node";

import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { PostHog } from "posthog-node";

/**
 * PostHog event forwarding via the posthog-node SDK.
 *
 * Uses "use node" directive since posthog-node requires Node.js runtime.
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

    const client = new PostHog(apiKey, {
      host: "https://us.i.posthog.com",
    });

    try {
      client.capture({
        distinctId,
        event: args.type,
        properties,
        timestamp: new Date(args.timestamp),
      });

      await client.shutdown();
    } catch {
      // Silently swallow errors — analytics should never break the app
    }
  },
});
