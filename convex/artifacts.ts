import { ConvexError } from "convex/values";
import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";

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

/** Max payload size: 5MB */
export const MAX_PAYLOAD_SIZE = 5 * 1024 * 1024;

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
    ownerId: v.id("users"),
    storageId: v.id("_storage"),
    expiresAt: v.optional(v.number()),
    plan: v.string(),
  },
  handler: async (ctx, args) => {
    // Transactional quota check: count and insert in the same transaction
    if (args.plan === "free") {
      const now = Date.now();
      const artifacts = await ctx.db
        .query("artifacts")
        .withIndex("by_ownerId", (q) => q.eq("ownerId", args.ownerId))
        .collect();

      const activeCount = artifacts.filter(
        (a) => !a.deletedAt && (!a.expiresAt || a.expiresAt > now),
      ).length;

      if (activeCount >= FREE_TIER_ARTIFACT_LIMIT) {
        throw new ConvexError({
          code: "QUOTA_EXCEEDED",
          message:
            "Free tier limit reached. Upgrade to Pro for more artifacts.",
        });
      }
    }

    const now = Date.now();
    return await ctx.db.insert("artifacts", {
      artifactId: args.artifactId,
      ownerId: args.ownerId,
      storageId: args.storageId,
      createdAt: now,
      updatedAt: now,
      expiresAt: args.expiresAt,
      viewCount: 0,
    });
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
 * Record a view for an artifact: increment viewCount, update lastViewedAt,
 * and emit an artifact_viewed event.
 * Designed to be called via ctx.scheduler.runAfter(0, ...) for non-blocking tracking.
 */
export const recordView = internalMutation({
  args: {
    artifactId: v.string(),
  },
  handler: async (ctx, args) => {
    const artifact = await ctx.db
      .query("artifacts")
      .withIndex("by_artifactId", (q) => q.eq("artifactId", args.artifactId))
      .unique();

    if (!artifact) {
      return;
    }

    const now = Date.now();

    // Increment view count and update lastViewedAt
    await ctx.db.patch(artifact._id, {
      viewCount: artifact.viewCount + 1,
      lastViewedAt: now,
    });

    // Emit artifact_viewed event
    await ctx.db.insert("events", {
      type: "artifact_viewed",
      artifactId: args.artifactId,
      timestamp: now,
    });
  },
});
