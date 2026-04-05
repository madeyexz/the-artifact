import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError } from "convex/values";
import { mutation, type MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { generateApiKey, hashApiKey } from "./_lib/apiKeyUtils";
import { buildUserActorId } from "./_lib/analytics";
import type { Doc } from "./_generated/dataModel";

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

  const isNewUser = existing.createdAt === undefined;

  if (isNewUser) {
    await ctx.runMutation(internal.events.trackEvent, {
      type: "signup_verified",
      userId: user._id,
      actorId: buildUserActorId(user._id),
      metadata: {
        source_surface: "dashboard",
        actor_type: "signed_in_user",
      },
      timestamp: now,
    });
  }

  return { identity, user, isNewUser };
}

async function getWorkspaceState(ctx: MutationCtx, user: Doc<"users">) {
  const workspace = await ctx.runMutation(
    internal.workspaces.ensureDefaultWorkspaceForUser,
    {
      userId: user._id,
    },
  );
  if (!workspace) {
    throw new ConvexError({
      code: "INTERNAL_ERROR",
      message: "Default workspace not found",
    });
  }

  const activeKey = await ctx.runQuery(
    internal.workspaces.getActiveWorkspaceKeyForWorkspace,
    {
      workspaceDbId: workspace._id,
    },
  );

  return {
    workspace,
    activeKey,
  };
}

export const generate = mutation({
  args: {},
  handler: async (ctx) => {
    const { user } = await getOrCreateCurrentUser(ctx);
    const { workspace, activeKey } = await getWorkspaceState(ctx, user);

    if (user.apiKeyHash || activeKey) {
      return {
        success: false,
        error: "API key already exists. Regenerate it to replace the current key.",
      };
    }

    const apiKey = generateApiKey();
    const apiKeyHash = await hashApiKey(apiKey);
    const now = Date.now();

    await ctx.runMutation(internal.workspaces.issueWorkspaceKey, {
      workspaceDbId: workspace._id,
      name: "default",
      apiKeyHash,
      revokeExisting: false,
    });
    await ctx.db.patch(user._id, { updatedAt: now });

    await ctx.runMutation(internal.events.trackEvent, {
      type: "api_key_issued",
      userId: user._id,
      actorId: buildUserActorId(user._id),
      metadata: {
        source_surface: "dashboard",
        actor_type: "signed_in_user",
      },
      timestamp: now,
    });

    return { success: true, apiKey };
  },
});

export const regenerate = mutation({
  args: {},
  handler: async (ctx) => {
    const { user } = await getOrCreateCurrentUser(ctx);
    const { workspace } = await getWorkspaceState(ctx, user);

    const apiKey = generateApiKey();
    const apiKeyHash = await hashApiKey(apiKey);
    const now = Date.now();

    await ctx.runMutation(internal.workspaces.issueWorkspaceKey, {
      workspaceDbId: workspace._id,
      name: "default",
      apiKeyHash,
      revokeExisting: true,
    });
    await ctx.db.patch(user._id, {
      apiKeyHash: undefined,
      updatedAt: now,
    });

    await ctx.runMutation(internal.events.trackEvent, {
      type: "api_key_regenerated",
      userId: user._id,
      actorId: buildUserActorId(user._id),
      metadata: {
        source_surface: "dashboard",
        actor_type: "signed_in_user",
      },
      timestamp: now,
    });

    return { success: true, apiKey };
  },
});
