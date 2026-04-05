"use node";

import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { PostHog } from "posthog-node";
import {
  buildUserActorId,
  flattenAnalyticsMetadata,
} from "./_lib/analytics";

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
    actorId: v.optional(v.string()),
    metadata: v.optional(v.any()),
    timestamp: v.number(),
  },
  handler: async (_ctx, args) => {
    const apiKey = process.env.POSTHOG_API_KEY;
    if (!apiKey) {
      // No API key configured — silently skip
      return;
    }

    const flattenedMetadata = flattenAnalyticsMetadata(args.metadata);
    const distinctId =
      args.actorId ??
      (typeof flattenedMetadata.actor_id === "string"
        ? flattenedMetadata.actor_id
        : undefined) ??
      (args.userId ? buildUserActorId(args.userId) : undefined) ??
      "anonymous";

    const properties: Record<string, unknown> = { ...flattenedMetadata };
    if (args.artifactId) {
      properties.artifactId = args.artifactId;
    }
    if (args.userId) {
      properties.user_id = args.userId;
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
