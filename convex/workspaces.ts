import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  mutation,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { hashApiKey } from "./_lib/apiKeyUtils";
import { buildUserActorId } from "./_lib/analytics";
import { ensureCurrentUserRecord } from "./users";

const WORKSPACE_ID_LENGTH = 10;
const WORKSPACE_ID_CHARS =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

const CLAIM_TOKEN_LENGTH = 24;
const CLAIM_TOKEN_CHARS =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

export const UNCLAIMED_WORKSPACE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const SANDBOX_ACTIVE_PUBLISHABLE_LIMIT = 3;

export function generateWorkspaceId(): string {
  const bytes = new Uint8Array(WORKSPACE_ID_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => WORKSPACE_ID_CHARS[b % WORKSPACE_ID_CHARS.length])
    .join("");
}

export function generateClaimToken(): string {
  const bytes = new Uint8Array(CLAIM_TOKEN_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => CLAIM_TOKEN_CHARS[b % CLAIM_TOKEN_CHARS.length])
    .join("");
}

function buildDefaultWorkspaceName(user: Doc<"users">) {
  return user.email ?? user.name ?? "My workspace";
}

async function linkLegacyUserResourcesToWorkspace(
  ctx: MutationCtx,
  userId: Id<"users">,
  workspaceId: Id<"workspaces">,
) {
  const [artifacts, apps, images] = await Promise.all([
    ctx.db
      .query("artifacts")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", userId))
      .collect(),
    ctx.db
      .query("apps")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", userId))
      .collect(),
    ctx.db
      .query("images")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", userId))
      .collect(),
  ]);

  for (const artifact of artifacts) {
    if (!artifact.workspaceId) {
      await ctx.db.patch(artifact._id, { workspaceId });
    }
  }

  for (const app of apps) {
    if (!app.workspaceId) {
      await ctx.db.patch(app._id, { workspaceId });
    }
  }

  for (const image of images) {
    if (!image.workspaceId) {
      await ctx.db.patch(image._id, { workspaceId });
    }
  }
}

async function linkWorkspaceResourcesToUser(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  userId: Id<"users">,
) {
  const [artifacts, apps, images, csvFiles, datasets] = await Promise.all([
    ctx.db
      .query("artifacts")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
      .collect(),
    ctx.db
      .query("apps")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
      .collect(),
    ctx.db
      .query("images")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
      .collect(),
    ctx.db
      .query("csvFiles")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
      .collect(),
    ctx.db
      .query("datasets")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
      .collect(),
  ]);

  for (const resource of [
    ...artifacts,
    ...apps,
    ...images,
    ...csvFiles,
    ...datasets,
  ]) {
    if (!resource.ownerId) {
      await ctx.db.patch(resource._id, { ownerId: userId });
    }
  }
}

async function getWorkspaceByWorkspaceId(
  ctx: QueryCtx | MutationCtx,
  workspaceId: string,
) {
  return await ctx.db
    .query("workspaces")
    .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
    .unique();
}

async function getActiveWorkspaceKeyByHash(
  ctx: QueryCtx | MutationCtx,
  apiKeyHash: string,
) {
  const key = await ctx.db
    .query("workspaceKeys")
    .withIndex("by_apiKeyHash", (q) => q.eq("apiKeyHash", apiKeyHash))
    .unique();
  if (!key || key.revokedAt) {
    return null;
  }
  return key;
}

async function getWorkspaceUsageSnapshot(
  ctx: QueryCtx | MutationCtx,
  workspaceId: Id<"workspaces">,
) {
  const now = Date.now();
  const [artifacts, apps, datasets, images, csvFiles] = await Promise.all([
    ctx.db
      .query("artifacts")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
      .collect(),
    ctx.db
      .query("apps")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
      .collect(),
    ctx.db
      .query("datasets")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
      .collect(),
    ctx.db
      .query("images")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
      .collect(),
    ctx.db
      .query("csvFiles")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
      .collect(),
  ]);

  return {
    activeArtifacts: artifacts.filter(
      (artifact) =>
        !artifact.deletedAt && (!artifact.expiresAt || artifact.expiresAt > now),
    ).length,
    activeApps: apps.filter(
      (app) => !app.deletedAt && (!app.expiresAt || app.expiresAt > now),
    ).length,
    activeDatasets: datasets.filter((dataset) => !dataset.deletedAt).length,
    activeImages: images.filter((image) => !image.deletedAt).length,
    activeCsvFiles: csvFiles.filter((file) => !file.deletedAt).length,
  };
}

export const getWorkspaceByPublicId = internalQuery({
  args: {
    workspaceId: v.string(),
  },
  handler: async (ctx, args) => {
    return await getWorkspaceByWorkspaceId(ctx, args.workspaceId);
  },
});

export const getWorkspaceByDbId = internalQuery({
  args: {
    workspaceDbId: v.id("workspaces"),
  },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.workspaceDbId);
  },
});

export const getWorkspaceKeyByHash = internalQuery({
  args: {
    apiKeyHash: v.string(),
  },
  handler: async (ctx, args) => {
    return await getActiveWorkspaceKeyByHash(ctx, args.apiKeyHash);
  },
});

export const getActiveWorkspaceKeyForWorkspace = internalQuery({
  args: {
    workspaceDbId: v.id("workspaces"),
  },
  handler: async (ctx, args) => {
    const keys = await ctx.db
      .query("workspaceKeys")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", args.workspaceDbId))
      .collect();
    return keys.find((key) => !key.revokedAt) ?? null;
  },
});

export const createWorkspace = internalMutation({
  args: {
    workspaceId: v.string(),
    name: v.optional(v.string()),
    plan: v.union(
      v.literal("sandbox"),
      v.literal("free"),
      v.literal("pro"),
    ),
    claimTokenHash: v.string(),
    claimExpiresAt: v.number(),
    apiKeyHash: v.string(),
    keyName: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const workspaceDbId = await ctx.db.insert("workspaces", {
      workspaceId: args.workspaceId,
      name: args.name,
      status: "unclaimed",
      plan: args.plan,
      claimTokenHash: args.claimTokenHash,
      claimExpiresAt: args.claimExpiresAt,
      createdAt: now,
      updatedAt: now,
    });

    const keyId = await ctx.db.insert("workspaceKeys", {
      workspaceId: workspaceDbId,
      name: args.keyName,
      apiKeyHash: args.apiKeyHash,
      createdAt: now,
    });

    return {
      workspaceDbId,
      keyId,
    };
  },
});

export const createPersonalWorkspace = internalMutation({
  args: {
    workspaceId: v.string(),
    name: v.optional(v.string()),
    apiKeyHash: v.string(),
    keyName: v.string(),
    claimTokenHash: v.string(),
    claimExpiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const workspaceDbId = await ctx.db.insert("workspaces", {
      workspaceId: args.workspaceId,
      name: args.name ?? "Personal workspace",
      status: "active",
      plan: "free",
      claimTokenHash: args.claimTokenHash,
      claimExpiresAt: args.claimExpiresAt,
      claimedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    const keyId = await ctx.db.insert("workspaceKeys", {
      workspaceId: workspaceDbId,
      name: args.keyName,
      apiKeyHash: args.apiKeyHash,
      createdAt: now,
    });

    return {
      workspaceDbId,
      keyId,
    };
  },
});

export const ensureDefaultWorkspaceForUser = internalMutation({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.userId);
    if (!user) {
      throw new ConvexError({
        code: "UNAUTHORIZED",
        message: "User not found",
      });
    }

    if (user.defaultWorkspaceId) {
      const existing = await ctx.db.get(user.defaultWorkspaceId);
      if (existing) {
        await linkLegacyUserResourcesToWorkspace(ctx, user._id, existing._id);
        return existing;
      }
    }

    const now = Date.now();
    const workspaceId = generateWorkspaceId();
    const workspaceDbId = await ctx.db.insert("workspaces", {
      workspaceId,
      name: buildDefaultWorkspaceName(user),
      status: "active",
      ownerUserId: user._id,
      plan: user.plan ?? "free",
      claimedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.patch(user._id, {
      defaultWorkspaceId: workspaceDbId,
      updatedAt: now,
    });

    await linkLegacyUserResourcesToWorkspace(ctx, user._id, workspaceDbId);

    return await ctx.db.get(workspaceDbId);
  },
});

export const syncWorkspacesForUserPlan = internalMutation({
  args: {
    userId: v.id("users"),
    plan: v.union(v.literal("free"), v.literal("pro")),
  },
  handler: async (ctx, args) => {
    const workspaces = await ctx.db
      .query("workspaces")
      .withIndex("by_ownerUserId", (q) => q.eq("ownerUserId", args.userId))
      .collect();
    const now = Date.now();

    for (const workspace of workspaces) {
      if (workspace.status !== "active" || workspace.plan === args.plan) {
        continue;
      }
      await ctx.db.patch(workspace._id, {
        plan: args.plan,
        updatedAt: now,
      });
    }
  },
});

export const issueWorkspaceKey = internalMutation({
  args: {
    workspaceDbId: v.id("workspaces"),
    name: v.string(),
    apiKeyHash: v.string(),
    revokeExisting: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    if (args.revokeExisting ?? true) {
      const existingKeys = await ctx.db
        .query("workspaceKeys")
        .withIndex("by_workspaceId", (q) => q.eq("workspaceId", args.workspaceDbId))
        .collect();
      for (const key of existingKeys) {
        if (!key.revokedAt) {
          await ctx.db.patch(key._id, { revokedAt: now });
        }
      }
    }

    const keyId = await ctx.db.insert("workspaceKeys", {
      workspaceId: args.workspaceDbId,
      name: args.name,
      apiKeyHash: args.apiKeyHash,
      createdAt: now,
    });

    return await ctx.db.get(keyId);
  },
});

export const claimWorkspace = mutation({
  args: {
    workspaceId: v.string(),
    claimToken: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await ensureCurrentUserRecord(ctx);

    const workspace = await getWorkspaceByWorkspaceId(ctx, args.workspaceId);
    if (!workspace) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Workspace not found",
      });
    }

    if (workspace.status === "active" && workspace.ownerUserId) {
      throw new ConvexError({
        code: "CONFLICT",
        message: "Workspace already claimed",
      });
    }

    if (!workspace.claimExpiresAt || workspace.claimExpiresAt <= Date.now()) {
      await ctx.runMutation(internal.events.trackEvent, {
        type: "workspace_claim_failed",
        userId: user._id,
        actorId: buildUserActorId(user._id),
        metadata: {
          workspace_id: workspace.workspaceId,
          failure_reason: "expired",
        },
        timestamp: Date.now(),
      });
      throw new ConvexError({
        code: "FORBIDDEN",
        message: "Claim token expired",
      });
    }

    const claimTokenHash = await hashApiKey(args.claimToken);
    if (claimTokenHash !== workspace.claimTokenHash) {
      await ctx.runMutation(internal.events.trackEvent, {
        type: "workspace_claim_failed",
        userId: user._id,
        actorId: buildUserActorId(user._id),
        metadata: {
          workspace_id: workspace.workspaceId,
          failure_reason: "invalid_token",
        },
        timestamp: Date.now(),
      });
      throw new ConvexError({
        code: "FORBIDDEN",
        message: "Invalid claim token",
      });
    }

    const now = Date.now();
    await ctx.db.patch(workspace._id, {
      ownerUserId: user._id,
      status: "active",
      plan: user.plan ?? "free",
      claimedAt: now,
      updatedAt: now,
      claimTokenHash: undefined,
      claimExpiresAt: undefined,
    });
    await ctx.db.patch(user._id, {
      defaultWorkspaceId: workspace._id,
      updatedAt: now,
    });
    await linkWorkspaceResourcesToUser(ctx, workspace._id, user._id);
    await linkLegacyUserResourcesToWorkspace(ctx, user._id, workspace._id);

    await ctx.runMutation(internal.events.trackEvent, {
      type: "workspace_claimed",
      userId: user._id,
      actorId: buildUserActorId(user._id),
      metadata: {
        workspace_id: workspace.workspaceId,
      },
      timestamp: now,
    });

    return {
      workspaceId: workspace.workspaceId,
      workspaceStatus: "active" as const,
      plan: user.plan ?? "free",
    };
  },
});

export const getWorkspaceUsage = internalQuery({
  args: {
    workspaceDbId: v.id("workspaces"),
  },
  handler: async (ctx, args) => {
    return await getWorkspaceUsageSnapshot(ctx, args.workspaceDbId);
  },
});

export const cleanupExpiredUnclaimedWorkspaces = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const workspaces = await ctx.db.query("workspaces").collect();

    for (const workspace of workspaces) {
      if (
        workspace.status !== "unclaimed" ||
        !workspace.claimExpiresAt ||
        workspace.claimExpiresAt > now
      ) {
        continue;
      }

      const keys = await ctx.db
        .query("workspaceKeys")
        .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspace._id))
        .collect();
      for (const key of keys) {
        await ctx.db.delete(key._id);
      }

      for await (const artifact of ctx.db
        .query("artifacts")
        .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspace._id))) {
        await ctx.storage.delete(artifact.storageId);
        await ctx.db.delete(artifact._id);
      }

      for await (const image of ctx.db
        .query("images")
        .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspace._id))) {
        await ctx.storage.delete(image.storageId);
        await ctx.db.delete(image._id);
      }

      for await (const app of ctx.db
        .query("apps")
        .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspace._id))) {
        await ctx.db.delete(app._id);
      }

      await ctx.db.delete(workspace._id);
    }
  },
});
