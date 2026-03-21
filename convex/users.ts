import { ConvexError, v } from "convex/values";
import {
  internalMutation,
  internalQuery,
  mutation,
  type ActionCtx,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";

type IdentityContext = QueryCtx | MutationCtx | ActionCtx;

function getIdentityEmail(identity: {
  email?: string | null;
  name?: string | null;
  subject: string;
  tokenIdentifier: string;
}) {
  return (
    identity.email ??
    identity.name ??
    identity.subject ??
    identity.tokenIdentifier
  );
}

async function findUserByTokenIdentifier(
  ctx: Pick<QueryCtx | MutationCtx, "db">,
  tokenIdentifier: string,
) {
  return await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) =>
      q.eq("tokenIdentifier", tokenIdentifier),
    )
    .unique();
}

async function upsertUserFromIdentity(
  ctx: MutationCtx,
  identity: {
    tokenIdentifier: string;
    email: string;
    name?: string;
    image?: string;
  },
) {
  const existing = await findUserByTokenIdentifier(ctx, identity.tokenIdentifier);
  const now = Date.now();

  if (existing) {
    await ctx.db.patch(existing._id, {
      email: identity.email,
      name: identity.name,
      image: identity.image,
      updatedAt: now,
    });

    return {
      ...existing,
      email: identity.email,
      name: identity.name,
      image: identity.image,
      updatedAt: now,
    };
  }

  const userId = await ctx.db.insert("users", {
    tokenIdentifier: identity.tokenIdentifier,
    email: identity.email,
    name: identity.name,
    image: identity.image,
    plan: "free",
    createdAt: now,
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

export const ensureCurrentUser = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await requireCurrentIdentity(ctx);
    return await upsertUserFromIdentity(ctx, {
      tokenIdentifier: identity.tokenIdentifier,
      email: getIdentityEmail(identity),
      name: identity.name ?? undefined,
      image: identity.pictureUrl ?? undefined,
    });
  },
});

export const ensureUserByIdentity = internalMutation({
  args: {
    tokenIdentifier: v.string(),
    email: v.string(),
    name: v.optional(v.string()),
    image: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return await upsertUserFromIdentity(ctx, args);
  },
});

export const getUserByTokenIdentifier = internalQuery({
  args: {
    tokenIdentifier: v.string(),
  },
  handler: async (ctx, args) => {
    return await findUserByTokenIdentifier(ctx, args.tokenIdentifier);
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
