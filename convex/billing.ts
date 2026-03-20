import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { FREE_TIER_TTL_MS } from "./artifacts";

/** Maximum number of artifacts to update per mutation (batching limit). */
const ARTIFACT_BATCH_SIZE = 100;

/**
 * Map LemonSqueezy subscription status to our app plan.
 *
 * Pro: active, on_trial, past_due, cancelled (grace period until ends_at)
 * Free: paused, unpaid, expired
 */
export function mapSubscriptionToPlan(
  status: string,
): "free" | "pro" {
  switch (status) {
    case "active":
    case "on_trial":
    case "past_due":
    case "cancelled": // grace period — still active until ends_at
      return "pro";
    case "paused":
    case "unpaid":
    case "expired":
      return "free";
    default:
      return "free";
  }
}

/**
 * Process a subscription_created webhook: upgrade user to Pro.
 * Sets plan to "pro", stores customerId, clears expiresAt on artifacts,
 * and emits plan_upgraded event. Idempotent — if already Pro, no-op.
 */
export const handleSubscriptionCreated = internalMutation({
  args: {
    userId: v.id("users"),
    customerId: v.string(),
    customerPortalUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.userId);
    if (!user) {
      // Unmatched customer — handled gracefully
      return;
    }

    // Idempotent: if already Pro, don't re-emit events
    if (user.plan === "pro") {
      return;
    }

    const now = Date.now();

    // Upgrade to Pro
    await ctx.db.patch(args.userId, {
      plan: "pro",
      lemonSqueezyCustomerId: args.customerId,
      lemonSqueezyCustomerPortalUrl: args.customerPortalUrl,
      updatedAt: now,
    });

    // Clear expiresAt on active artifacts in batches of ARTIFACT_BATCH_SIZE.
    // If there are more, schedule a continuation mutation to handle the rest.
    const result = await ctx.db
      .query("artifacts")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", args.userId))
      .paginate({ numItems: ARTIFACT_BATCH_SIZE, cursor: null });

    for (const artifact of result.page) {
      if (!artifact.deletedAt && artifact.expiresAt) {
        await ctx.db.patch(artifact._id, {
          expiresAt: undefined,
        });
      }
    }

    if (!result.isDone) {
      // Schedule continuation for remaining artifacts with cursor
      await ctx.scheduler.runAfter(
        0,
        internal.billing.batchClearExpiresAt,
        { userId: args.userId, cursor: result.continueCursor },
      );
    }

    // Emit plan_upgraded event
    await ctx.db.insert("events", {
      type: "plan_upgraded",
      userId: args.userId,
      timestamp: now,
    });

    // Forward to PostHog
    await ctx.scheduler.runAfter(0, internal.posthog.forwardEventToPostHog, {
      type: "plan_upgraded",
      userId: args.userId,
      timestamp: now,
    });
  },
});

/**
 * Process a subscription_updated webhook: sync plan state.
 * Maps LemonSqueezy status to our plan and applies side effects.
 */
export const handleSubscriptionUpdated = internalMutation({
  args: {
    userId: v.id("users"),
    customerId: v.string(),
    status: v.string(),
    customerPortalUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.userId);
    if (!user) {
      return;
    }

    const newPlan = mapSubscriptionToPlan(args.status);
    const now = Date.now();

    // Update customer ID, plan, and portal URL
    await ctx.db.patch(args.userId, {
      plan: newPlan,
      lemonSqueezyCustomerId: args.customerId,
      lemonSqueezyCustomerPortalUrl: args.customerPortalUrl,
      updatedAt: now,
    });

    // Handle plan change side effects
    if (newPlan === "pro" && user.plan === "free") {
      // Upgrade: clear expiresAt on artifacts in batches
      const clearResult = await ctx.db
        .query("artifacts")
        .withIndex("by_ownerId", (q) => q.eq("ownerId", args.userId))
        .paginate({ numItems: ARTIFACT_BATCH_SIZE, cursor: null });

      for (const artifact of clearResult.page) {
        if (!artifact.deletedAt && artifact.expiresAt) {
          await ctx.db.patch(artifact._id, {
            expiresAt: undefined,
          });
        }
      }

      if (!clearResult.isDone) {
        await ctx.scheduler.runAfter(
          0,
          internal.billing.batchClearExpiresAt,
          { userId: args.userId, cursor: clearResult.continueCursor },
        );
      }

      // Emit plan_upgraded event
      await ctx.db.insert("events", {
        type: "plan_upgraded",
        userId: args.userId,
        timestamp: now,
      });

      // Forward to PostHog
      await ctx.scheduler.runAfter(0, internal.posthog.forwardEventToPostHog, {
        type: "plan_upgraded",
        userId: args.userId,
        timestamp: now,
      });
    } else if (newPlan === "free" && user.plan === "pro") {
      // Downgrade: set expiresAt on active artifacts in batches
      const setResult = await ctx.db
        .query("artifacts")
        .withIndex("by_ownerId", (q) => q.eq("ownerId", args.userId))
        .paginate({ numItems: ARTIFACT_BATCH_SIZE, cursor: null });

      for (const artifact of setResult.page) {
        if (!artifact.deletedAt && !artifact.expiresAt) {
          await ctx.db.patch(artifact._id, {
            expiresAt: now + FREE_TIER_TTL_MS,
          });
        }
      }

      if (!setResult.isDone) {
        await ctx.scheduler.runAfter(
          0,
          internal.billing.batchSetExpiresAt,
          { userId: args.userId, cursor: setResult.continueCursor },
        );
      }
    }
  },
});

/**
 * Process a subscription_expired webhook: downgrade to free.
 * Sets plan to "free" and applies expiresAt to existing artifacts.
 */
export const handleSubscriptionExpired = internalMutation({
  args: {
    userId: v.id("users"),
    customerId: v.string(),
    customerPortalUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.userId);
    if (!user) {
      return;
    }

    const now = Date.now();

    // Downgrade to free
    await ctx.db.patch(args.userId, {
      plan: "free",
      updatedAt: now,
    });

    // Set expiresAt on active artifacts that don't have one, in batches
    const result = await ctx.db
      .query("artifacts")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", args.userId))
      .paginate({ numItems: ARTIFACT_BATCH_SIZE, cursor: null });

    for (const artifact of result.page) {
      if (!artifact.deletedAt && !artifact.expiresAt) {
        await ctx.db.patch(artifact._id, {
          expiresAt: now + FREE_TIER_TTL_MS,
        });
      }
    }

    if (!result.isDone) {
      await ctx.scheduler.runAfter(
        0,
        internal.billing.batchSetExpiresAt,
        { userId: args.userId, cursor: result.continueCursor },
      );
    }
  },
});

/**
 * Batch continuation: clear expiresAt on remaining artifacts for a user.
 * Processes up to ARTIFACT_BATCH_SIZE artifacts per invocation,
 * scheduling itself again with the cursor if more remain.
 */
export const batchClearExpiresAt = internalMutation({
  args: {
    userId: v.id("users"),
    cursor: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const result = await ctx.db
      .query("artifacts")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", args.userId))
      .paginate({ numItems: ARTIFACT_BATCH_SIZE, cursor: args.cursor });

    for (const artifact of result.page) {
      if (!artifact.deletedAt && artifact.expiresAt) {
        await ctx.db.patch(artifact._id, { expiresAt: undefined });
      }
    }

    if (!result.isDone) {
      await ctx.scheduler.runAfter(
        0,
        internal.billing.batchClearExpiresAt,
        { userId: args.userId, cursor: result.continueCursor },
      );
    }
  },
});

/**
 * Batch continuation: set expiresAt on remaining artifacts for a user.
 * Processes up to ARTIFACT_BATCH_SIZE artifacts per invocation,
 * scheduling itself again with the cursor if more remain.
 */
export const batchSetExpiresAt = internalMutation({
  args: {
    userId: v.id("users"),
    cursor: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const result = await ctx.db
      .query("artifacts")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", args.userId))
      .paginate({ numItems: ARTIFACT_BATCH_SIZE, cursor: args.cursor });

    for (const artifact of result.page) {
      if (!artifact.deletedAt && !artifact.expiresAt) {
        await ctx.db.patch(artifact._id, { expiresAt: now + FREE_TIER_TTL_MS });
      }
    }

    if (!result.isDone) {
      await ctx.scheduler.runAfter(
        0,
        internal.billing.batchSetExpiresAt,
        { userId: args.userId, cursor: result.continueCursor },
      );
    }
  },
});
