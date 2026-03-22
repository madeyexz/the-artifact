import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError } from "convex/values";
import { mutation, type MutationCtx } from "./_generated/server";
import { generateApiKey, hashApiKey } from "./apiKeyUtils";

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

async function getOrCreateCurrentUser(
  ctx: MutationCtx,
) {
  const identity = await ctx.auth.getUserIdentity();
  const userId = await getAuthUserId(ctx);
  if (!identity || !userId) {
    throw new ConvexError({ code: "UNAUTHORIZED", message: "Unauthorized" });
  }

  const existing = await ctx.db.get(userId);
  if (!existing) {
    throw new ConvexError({
      code: "INTERNAL_ERROR",
      message: "Authenticated user record not found",
    });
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
  if (!user) {
    throw new ConvexError({
      code: "INTERNAL_ERROR",
      message: "Failed to create user",
    });
  }

  return { identity, user };
}

export const generate = mutation({
  args: {},
  handler: async (ctx) => {
    const { user } = await getOrCreateCurrentUser(ctx);

    if (user.apiKeyHash) {
      return {
        success: false,
        error: "API key already exists. Regenerate it to replace the current key.",
      };
    }

    const apiKey = generateApiKey();
    const apiKeyHash = await hashApiKey(apiKey);
    const now = Date.now();

    await ctx.db.patch(user._id, {
      apiKeyHash,
      updatedAt: now,
    });

    return { success: true, apiKey };
  },
});

export const regenerate = mutation({
  args: {},
  handler: async (ctx) => {
    const { user } = await getOrCreateCurrentUser(ctx);

    const apiKey = generateApiKey();
    const apiKeyHash = await hashApiKey(apiKey);
    const now = Date.now();

    await ctx.db.patch(user._id, {
      apiKeyHash,
      updatedAt: now,
    });

    return { success: true, apiKey };
  },
});
