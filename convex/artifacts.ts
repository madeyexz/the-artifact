import { ConvexError } from "convex/values";
import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import {
  bucketArtifactSize,
  buildUserActorId,
  mergeAnalyticsMetadata,
} from "./_lib/analytics";
import { quotaExceededMessage } from "./_lib/billingMessages";

const ARTIFACT_ID_LENGTH = 8;
const ARTIFACT_ID_CHARS =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/**
 * Generate a short, opaque, alphanumeric artifact ID.
 */
export function generateArtifactId(): string {
  const bytes = new Uint8Array(ARTIFACT_ID_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => ARTIFACT_ID_CHARS[b % ARTIFACT_ID_CHARS.length])
    .join("");
}

/** Max payload size: ~4.9MB (slightly below 5MB to avoid Convex platform TLS boundary issues) */
export const MAX_PAYLOAD_SIZE = Math.floor(4.9 * 1024 * 1024);

/** Free-tier active artifact limit */
export const FREE_TIER_ARTIFACT_LIMIT = 3;

/** Free-tier artifact TTL: 24 hours in ms */
export const FREE_TIER_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Count active (non-deleted, non-expired) artifacts for a user.
 */
export const countActiveArtifacts = internalQuery({
  args: {
    ownerId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const artifacts = await ctx.db
      .query("artifacts")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", args.ownerId))
      .collect();

    return artifacts.filter(
      (a) => !a.deletedAt && (!a.expiresAt || a.expiresAt > now),
    ).length;
  },
});

/**
 * Create an artifact record in the database with transactional quota check.
 * Internal only. Called from the HTTP action after storing the HTML blob.
 *
 * The quota check and insert happen in the same transaction to prevent
 * TOCTOU race conditions (two concurrent requests both passing the check).
 *
 * Throws ConvexError with code "QUOTA_EXCEEDED" if the free-tier limit is reached.
 */
export const createArtifact = internalMutation({
  args: {
    artifactId: v.string(),
    ownerId: v.optional(v.id("users")),
    workspaceId: v.id("workspaces"),
    storageId: v.id("_storage"),
    title: v.optional(v.string()),
    byteSize: v.optional(v.number()),
    expiresAt: v.optional(v.number()),
    plan: v.string(),
  },
  handler: async (ctx, args) => {
    const existingArtifacts = args.ownerId
      ? await ctx.db
          .query("artifacts")
          .withIndex("by_ownerId", (q) => q.eq("ownerId", args.ownerId))
          .take(1)
      : await ctx.db
          .query("artifacts")
          .withIndex("by_workspaceId", (q) => q.eq("workspaceId", args.workspaceId))
          .take(1);
    const isFirstArtifactCreated = existingArtifacts.length === 0;

    // Transactional quota check: count artifacts + apps in the same transaction.
    if (args.plan === "free") {
      const now = Date.now();
      const [artifacts, apps] = args.ownerId
        ? await Promise.all([
            ctx.db
              .query("artifacts")
              .withIndex("by_ownerId", (q) => q.eq("ownerId", args.ownerId!))
              .collect(),
            ctx.db
              .query("apps")
              .withIndex("by_ownerId", (q) => q.eq("ownerId", args.ownerId!))
              .collect(),
          ])
        : await Promise.all([
            ctx.db
              .query("artifacts")
              .withIndex("by_workspaceId", (q) => q.eq("workspaceId", args.workspaceId))
              .collect(),
            ctx.db
              .query("apps")
              .withIndex("by_workspaceId", (q) => q.eq("workspaceId", args.workspaceId))
              .collect(),
          ]);

      const activeCount = artifacts.filter(
        (a) => !a.deletedAt && (!a.expiresAt || a.expiresAt > now),
      ).length + apps.filter(
        (a) => !a.deletedAt && (!a.expiresAt || a.expiresAt > now),
      ).length;

      if (activeCount >= FREE_TIER_ARTIFACT_LIMIT) {
        throw new ConvexError({
          code: "QUOTA_EXCEEDED",
          message: quotaExceededMessage("artifacts"),
        });
      }
    }

    const now = Date.now();
    await ctx.db.insert("artifacts", {
      artifactId: args.artifactId,
      ownerId: args.ownerId,
      workspaceId: args.workspaceId,
      storageId: args.storageId,
      title: args.title,
      byteSize: args.byteSize,
      createdAt: now,
      updatedAt: now,
      expiresAt: args.expiresAt,
      viewCount: 0,
    });

    return {
      isFirstArtifactCreated,
    };
  },
});

/**
 * Look up an artifact by its public artifactId. Internal only.
 */
export const getByArtifactId = internalQuery({
  args: {
    artifactId: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("artifacts")
      .withIndex("by_artifactId", (q) => q.eq("artifactId", args.artifactId))
      .unique();
  },
});

/**
 * Update an artifact's stored HTML. Internal only.
 * Validates ownership and that the artifact is not soft-deleted.
 * Returns the artifact's public artifactId on success, or throws ConvexError.
 */
export const updateArtifact = internalMutation({
  args: {
    artifactId: v.string(),
    ownerId: v.id("users"),
    newStorageId: v.id("_storage"),
    title: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const artifact = await ctx.db
      .query("artifacts")
      .withIndex("by_artifactId", (q) => q.eq("artifactId", args.artifactId))
      .unique();

    if (!artifact || artifact.deletedAt) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Artifact not found" });
    }

    if (artifact.ownerId !== args.ownerId) {
      throw new ConvexError({ code: "FORBIDDEN", message: "Forbidden" });
    }

    // Delete old blob from storage
    await ctx.storage.delete(artifact.storageId);

    const now = Date.now();
    const patch: Record<string, unknown> = {
      storageId: args.newStorageId,
      updatedAt: now,
    };
    if (args.title !== undefined) {
      patch.title = args.title;
    }
    await ctx.db.patch(artifact._id, patch);

    return { artifactId: artifact.artifactId };
  },
});

export const updateArtifactInWorkspace = internalMutation({
  args: {
    artifactId: v.string(),
    workspaceId: v.id("workspaces"),
    newStorageId: v.id("_storage"),
    title: v.optional(v.string()),
    byteSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const artifact = await ctx.db
      .query("artifacts")
      .withIndex("by_artifactId", (q) => q.eq("artifactId", args.artifactId))
      .unique();

    if (!artifact || artifact.deletedAt) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Artifact not found" });
    }

    if (artifact.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "FORBIDDEN", message: "Forbidden" });
    }

    await ctx.storage.delete(artifact.storageId);

    const patch: Record<string, unknown> = {
      storageId: args.newStorageId,
      updatedAt: Date.now(),
    };
    if (args.title !== undefined) {
      patch.title = args.title;
    }
    if (args.byteSize !== undefined) {
      patch.byteSize = args.byteSize;
    }
    await ctx.db.patch(artifact._id, patch);

    return { artifactId: artifact.artifactId };
  },
});

/**
 * List active artifacts for a user. Internal only.
 * Excludes soft-deleted and expired artifacts.
 * Returns minimal metadata: artifactId, createdAt, updatedAt.
 */
export const listUserArtifacts = internalQuery({
  args: {
    ownerId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const artifacts = await ctx.db
      .query("artifacts")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", args.ownerId))
      .collect();

    return artifacts
      .filter((a) => !a.deletedAt && (!a.expiresAt || a.expiresAt > now))
      .map((a) => ({
        artifactId: a.artifactId,
        title: a.title,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
      }));
  },
});

export const listWorkspaceArtifacts = internalQuery({
  args: {
    workspaceId: v.id("workspaces"),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const artifacts = await ctx.db
      .query("artifacts")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", args.workspaceId))
      .collect();

    return artifacts
      .filter((artifact) => !artifact.deletedAt && (!artifact.expiresAt || artifact.expiresAt > now))
      .map((artifact) => ({
        artifactId: artifact.artifactId,
        title: artifact.title,
        byteSize: artifact.byteSize,
        createdAt: artifact.createdAt,
        updatedAt: artifact.updatedAt,
        expiresAt: artifact.expiresAt,
        viewCount: artifact.viewCount,
        lastViewedAt: artifact.lastViewedAt,
      }));
  },
});

/**
 * Soft-delete an artifact. Internal only.
 * Validates ownership and that the artifact is not already deleted.
 * Sets deletedAt to current time.
 */
export const softDeleteArtifact = internalMutation({
  args: {
    artifactId: v.string(),
    ownerId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const artifact = await ctx.db
      .query("artifacts")
      .withIndex("by_artifactId", (q) => q.eq("artifactId", args.artifactId))
      .unique();

    if (!artifact || artifact.deletedAt) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Artifact not found" });
    }

    if (artifact.ownerId !== args.ownerId) {
      throw new ConvexError({ code: "FORBIDDEN", message: "Forbidden" });
    }

    const now = Date.now();
    await ctx.db.patch(artifact._id, {
      deletedAt: now,
    });

    return { artifactId: artifact.artifactId };
  },
});

export const softDeleteArtifactInWorkspace = internalMutation({
  args: {
    artifactId: v.string(),
    workspaceId: v.id("workspaces"),
  },
  handler: async (ctx, args) => {
    const artifact = await ctx.db
      .query("artifacts")
      .withIndex("by_artifactId", (q) => q.eq("artifactId", args.artifactId))
      .unique();

    if (!artifact || artifact.deletedAt) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Artifact not found" });
    }

    if (artifact.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "FORBIDDEN", message: "Forbidden" });
    }

    await ctx.db.patch(artifact._id, {
      deletedAt: Date.now(),
    });

    return { artifactId: artifact.artifactId };
  },
});

/**
 * Record a view for an artifact: increment viewCount, update lastViewedAt,
 * and emit an artifact_viewed event.
 * Designed to be called via ctx.scheduler.runAfter(0, ...) for non-blocking tracking.
 */
export const recordView = internalMutation({
  args: {
    artifactId: v.string(),
    artifactSizeBytes: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const artifact = await ctx.db
      .query("artifacts")
      .withIndex("by_artifactId", (q) => q.eq("artifactId", args.artifactId))
      .unique();

    if (!artifact) {
      return;
    }

    let isFirstArtifactViewed = artifact.viewCount === 0;
    if (isFirstArtifactViewed && artifact.ownerId) {
      for await (const ownerArtifact of ctx.db
        .query("artifacts")
        .withIndex("by_ownerId", (q) => q.eq("ownerId", artifact.ownerId))) {
        if (ownerArtifact._id !== artifact._id && ownerArtifact.viewCount > 0) {
          isFirstArtifactViewed = false;
          break;
        }
      }
    }

    const now = Date.now();
    const artifactSizeBucket = bucketArtifactSize(args.artifactSizeBytes);

    // Increment view count and update lastViewedAt
    await ctx.db.patch(artifact._id, {
      viewCount: artifact.viewCount + 1,
      lastViewedAt: now,
    });

    await ctx.runMutation(internal.events.trackEvent, {
      type: "artifact_viewed",
      artifactId: args.artifactId,
      metadata: mergeAnalyticsMetadata(
        {
          source_surface: "public_artifact",
          actor_type: "anonymous_web",
        },
        { artifact_size_bucket: artifactSizeBucket },
      ),
      timestamp: now,
    });

    if (isFirstArtifactViewed && artifact.ownerId) {
      await ctx.runMutation(internal.events.trackEvent, {
        type: "first_artifact_viewed",
        userId: artifact.ownerId,
        actorId: buildUserActorId(artifact.ownerId),
        artifactId: args.artifactId,
        metadata: mergeAnalyticsMetadata(
          {
            source_surface: "public_artifact",
            actor_type: "signed_in_user",
            viewer_actor_type: "anonymous_web",
          },
          { artifact_size_bucket: artifactSizeBucket },
        ),
        timestamp: now,
      });
    }
  },
});
