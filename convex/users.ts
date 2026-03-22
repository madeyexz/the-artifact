import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  mutation,
  type ActionCtx,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";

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

  return await ctx.db.get(userId);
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
    const identity = await requireCurrentIdentity(ctx);
    const userId = await requireCurrentUserId(ctx);
    return await syncUserRecord(ctx, userId, identity);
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
    return await syncUserRecord(ctx, args.userId, {
      tokenIdentifier: args.tokenIdentifier,
      email: args.email,
      name: args.name,
      pictureUrl: args.image,
      subject: args.tokenIdentifier,
    });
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
