import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  mutation,
  type ActionCtx,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { buildUserActorId } from "./_lib/analytics";

type IdentityContext = QueryCtx | MutationCtx | ActionCtx;
type UserWriteContext = Pick<MutationCtx, "db">;
type AuthIdentity = {
  email?: string | null;
  name?: string | null;
  pictureUrl?: string | null;
  subject: string;
  tokenIdentifier: string;
};

function getIdentityEmail(identity: AuthIdentity) {
  return (
    identity.email ??
    identity.name ??
    identity.subject ??
    identity.tokenIdentifier
  );
}

async function syncUserRecord(
  ctx: UserWriteContext,
  userId: Id<"users">,
  identity: AuthIdentity,
) {
  const existing = await ctx.db.get(userId);
  if (!existing) {
    throw new ConvexError({ code: "UNAUTHORIZED", message: "Unauthorized" });
  }

  const now = Date.now();
  await ctx.db.patch(userId, {
    tokenIdentifier: identity.tokenIdentifier,
    email: existing.email ?? identity.email ?? getIdentityEmail(identity),
    name: identity.name ?? existing.name,
    image: identity.pictureUrl ?? existing.image,
    plan: existing.plan ?? "free",
    createdAt: existing.createdAt ?? now,
    updatedAt: now,
  });

  const user = await ctx.db.get(userId);
  return {
    user,
    isNewUser: existing.createdAt === undefined,
  };
}

export async function ensureCurrentUserRecord(
  ctx: MutationCtx,
): Promise<{
  identity: AuthIdentity;
  user: Doc<"users">;
  isNewUser: boolean;
}> {
  const identity = await requireCurrentIdentity(ctx);
  const userId = await requireCurrentUserId(ctx);
  const result = await syncUserRecord(ctx, userId, identity);

  if (!result.user) {
    throw new ConvexError({
      code: "INTERNAL_ERROR",
      message: "Failed to load current user",
    });
  }

  return {
    identity,
    user: result.user,
    isNewUser: result.isNewUser,
  };
}

export async function getCurrentIdentity(ctx: IdentityContext) {
  return await ctx.auth.getUserIdentity();
}

export async function requireCurrentIdentity(ctx: IdentityContext) {
  const identity = await getCurrentIdentity(ctx);
  if (!identity) {
    throw new ConvexError({ code: "UNAUTHORIZED", message: "Unauthorized" });
  }
  return identity;
}

export async function requireCurrentUserId(ctx: IdentityContext) {
  const userId = await getAuthUserId(ctx);
  if (!userId) {
    throw new ConvexError({ code: "UNAUTHORIZED", message: "Unauthorized" });
  }
  return userId;
}

export const ensureCurrentUser = mutation({
  args: {},
  handler: async (ctx) => {
    const result = await ensureCurrentUserRecord(ctx);

    if (result.isNewUser) {
      await ctx.runMutation(internal.events.trackEvent, {
        type: "signup_verified",
        userId: result.user._id,
        actorId: buildUserActorId(result.user._id),
        metadata: {
          source_surface: "dashboard",
          actor_type: "signed_in_user",
        },
        timestamp: Date.now(),
      });
    }

    return result.user;
  },
});

export const ensureUserById = internalMutation({
  args: {
    userId: v.id("users"),
    tokenIdentifier: v.string(),
    email: v.optional(v.string()),
    name: v.optional(v.string()),
    image: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const result = await syncUserRecord(ctx, args.userId, {
      tokenIdentifier: args.tokenIdentifier,
      email: args.email,
      name: args.name,
      pictureUrl: args.image,
      subject: args.tokenIdentifier,
    });

    return result.user;
  },
});

export const getUserByApiKeyHash = internalQuery({
  args: {
    apiKeyHash: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("users")
      .withIndex("by_apiKeyHash", (q) => q.eq("apiKeyHash", args.apiKeyHash))
      .unique();
  },
});

export const getUserById = internalQuery({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.userId);
  },
});
