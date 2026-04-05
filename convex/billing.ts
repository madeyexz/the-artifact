import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, internalQuery } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { FREE_TIER_TTL_MS } from "./artifacts";
import { buildUserActorId } from "./_lib/analytics";

const ARTIFACT_BATCH_SIZE = 100;
type StripeSubscriptionEventType =
  | "customer.subscription.created"
  | "customer.subscription.updated"
  | "customer.subscription.deleted";

type StripeSubscriptionSyncArgs = {
  eventId: string;
  eventType: StripeSubscriptionEventType;
  stripeCustomerId?: string;
  stripeSubscriptionId: string;
  userId?: Id<"users">;
  status?: string;
};

export function mapStripeSubscriptionToPlan(status: string): "free" | "pro" {
  switch (status) {
    case "active":
    case "trialing":
    case "past_due":
      return "pro";
    default:
      return "free";
  }
}

async function clearArtifactExpirations(
  ctx: MutationCtx,
  userId: Id<"users">,
) {
  const result = await clearArtifactExpirationBatch(ctx, userId, null);

  if (!result.isDone) {
    await ctx.scheduler.runAfter(0, internal.billing.batchClearExpiresAt, {
      userId,
      cursor: result.continueCursor,
    });
  }
}

async function clearArtifactExpirationBatch(
  ctx: MutationCtx,
  userId: Id<"users">,
  cursor: string | null,
) {
  const result = await ctx.db
    .query("artifacts")
    .withIndex("by_ownerId", (q) => q.eq("ownerId", userId))
    .paginate({ numItems: ARTIFACT_BATCH_SIZE, cursor });

  for (const artifact of result.page) {
    if (!artifact.deletedAt && artifact.expiresAt) {
      await ctx.db.patch(artifact._id, { expiresAt: undefined });
    }
  }

  return {
    continueCursor: result.continueCursor,
    isDone: result.isDone,
  };
}

async function setArtifactExpirations(
  ctx: MutationCtx,
  userId: Id<"users">,
  now: number,
) {
  const result = await ctx.db
    .query("artifacts")
    .withIndex("by_ownerId", (q) => q.eq("ownerId", userId))
    .paginate({ numItems: ARTIFACT_BATCH_SIZE, cursor: null });

  for (const artifact of result.page) {
    if (!artifact.deletedAt && !artifact.expiresAt) {
      await ctx.db.patch(artifact._id, { expiresAt: now + FREE_TIER_TTL_MS });
    }
  }

  if (!result.isDone) {
    await ctx.scheduler.runAfter(0, internal.billing.batchSetExpiresAt, {
      userId,
      cursor: result.continueCursor,
    });
  }
}

async function emitPlanUpgrade(
  ctx: MutationCtx,
  userId: Id<"users">,
  now: number,
) {
  await ctx.runMutation(internal.events.trackEvent, {
    type: "plan_upgraded",
    userId,
    actorId: buildUserActorId(userId),
    metadata: {
      source_surface: "billing",
      actor_type: "signed_in_user",
    },
    timestamp: now,
  });
}

async function insertStripeWebhookEvent(
  ctx: MutationCtx,
  args: StripeSubscriptionSyncArgs,
  now: number,
  userId?: Id<"users">,
) {
  await ctx.db.insert("stripeWebhookEvents", {
    eventId: args.eventId,
    eventType: args.eventType,
    stripeCustomerId: args.stripeCustomerId,
    stripeSubscriptionId: args.stripeSubscriptionId,
    userId,
    processedAt: now,
  });
}

export const getStripeWebhookEventByEventId = internalQuery({
  args: {
    eventId: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("stripeWebhookEvents")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .unique();
  },
});

export const syncStripeSubscription = internalMutation({
  args: {
    eventId: v.string(),
    eventType: v.union(
      v.literal("customer.subscription.created"),
      v.literal("customer.subscription.updated"),
      v.literal("customer.subscription.deleted"),
    ),
    stripeCustomerId: v.optional(v.string()),
    stripeSubscriptionId: v.string(),
    userId: v.optional(v.id("users")),
    status: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("stripeWebhookEvents")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .unique();

    if (existing) {
      return { processed: false as const, reason: "duplicate" };
    }

    const now = Date.now();
    const user = args.userId ? await ctx.db.get(args.userId) : null;

    if (!user) {
      await insertStripeWebhookEvent(ctx, args, now);

      return { processed: true as const, matchedUser: false as const };
    }

    const newPlan =
      args.eventType === "customer.subscription.deleted"
        ? "free"
        : mapStripeSubscriptionToPlan(args.status ?? "");

    if (newPlan === "pro" && user.plan === "free") {
      await ctx.db.patch(user._id, {
        plan: "pro",
        updatedAt: now,
      });
      await ctx.runMutation(internal.workspaces.syncWorkspacesForUserPlan, {
        userId: user._id,
        plan: "pro",
      });
      await clearArtifactExpirations(ctx, user._id);
      await emitPlanUpgrade(ctx, user._id, now);
    } else if (newPlan === "free" && user.plan === "pro") {
      await ctx.db.patch(user._id, {
        plan: "free",
        updatedAt: now,
      });
      await ctx.runMutation(internal.workspaces.syncWorkspacesForUserPlan, {
        userId: user._id,
        plan: "free",
      });
      await setArtifactExpirations(ctx, user._id, now);
      await ctx.runMutation(internal.events.trackEvent, {
        type: "subscription_cancelled",
        userId: user._id,
        actorId: buildUserActorId(user._id),
        metadata: {
          source_surface: "billing",
          actor_type: "signed_in_user",
          stripe_event_type: args.eventType,
        },
        timestamp: now,
      });
    } else {
      await ctx.db.patch(user._id, {
        updatedAt: now,
      });
    }

    await insertStripeWebhookEvent(ctx, args, now, user._id);

    return {
      processed: true as const,
      matchedUser: true as const,
      plan: newPlan,
    };
  },
});

export const finalizeStripeProUpgrade = internalMutation({
  args: {
    eventId: v.string(),
    eventType: v.union(
      v.literal("customer.subscription.created"),
      v.literal("customer.subscription.updated"),
      v.literal("customer.subscription.deleted"),
    ),
    stripeCustomerId: v.optional(v.string()),
    stripeSubscriptionId: v.string(),
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("stripeWebhookEvents")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .unique();

    if (existing) {
      return { processed: false as const, reason: "duplicate" };
    }

    const now = Date.now();
    const user = await ctx.db.get(args.userId);

    if (!user) {
      await insertStripeWebhookEvent(ctx, args, now);
      return { processed: true as const, matchedUser: false as const };
    }

    if (user.plan === "free") {
      await ctx.db.patch(user._id, {
        plan: "pro",
        updatedAt: now,
      });
      await ctx.runMutation(internal.workspaces.syncWorkspacesForUserPlan, {
        userId: user._id,
        plan: "pro",
      });
      await emitPlanUpgrade(ctx, user._id, now);
    } else {
      await ctx.db.patch(user._id, {
        updatedAt: now,
      });
    }

    await insertStripeWebhookEvent(ctx, args, now, user._id);

    return {
      processed: true as const,
      matchedUser: true as const,
      plan: "pro" as const,
    };
  },
});

export const handleSubscriptionCreated = internalMutation({
  args: {
    userId: v.id("users"),
    customerId: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.runMutation(internal.billing.syncStripeSubscription, {
      eventId: `legacy-created:${args.userId}:${args.customerId}`,
      eventType: "customer.subscription.created" as StripeSubscriptionEventType,
      stripeCustomerId: args.customerId,
      stripeSubscriptionId: `legacy-subscription:${args.customerId}`,
      userId: args.userId,
      status: "active",
    });
  },
});

export const handleSubscriptionUpdated = internalMutation({
  args: {
    userId: v.id("users"),
    customerId: v.string(),
    status: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.runMutation(internal.billing.syncStripeSubscription, {
      eventId: `legacy-updated:${args.userId}:${args.customerId}:${args.status}`,
      eventType: "customer.subscription.updated" as StripeSubscriptionEventType,
      stripeCustomerId: args.customerId,
      stripeSubscriptionId: `legacy-subscription:${args.customerId}`,
      userId: args.userId,
      status: args.status,
    });
  },
});

export const handleSubscriptionExpired = internalMutation({
  args: {
    userId: v.id("users"),
    customerId: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.runMutation(internal.billing.syncStripeSubscription, {
      eventId: `legacy-deleted:${args.userId}:${args.customerId}`,
      eventType: "customer.subscription.deleted" as StripeSubscriptionEventType,
      stripeCustomerId: args.customerId,
      stripeSubscriptionId: `legacy-subscription:${args.customerId}`,
      userId: args.userId,
      status: "canceled",
    });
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
    scheduleContinuation: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const result = await clearArtifactExpirationBatch(
      ctx,
      args.userId,
      args.cursor,
    );

    if ((args.scheduleContinuation ?? true) && !result.isDone) {
      await ctx.scheduler.runAfter(
        0,
        internal.billing.batchClearExpiresAt,
        { userId: args.userId, cursor: result.continueCursor },
      );
    }

    return result;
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
