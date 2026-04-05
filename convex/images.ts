import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { mergeAnalyticsMetadata } from "./_lib/analytics";

const IMAGE_ID_LENGTH = 8;
const IMAGE_ID_CHARS =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

export const MAX_IMAGE_PAYLOAD_SIZE = Math.floor(4.9 * 1024 * 1024);

export function generateImageId(): string {
  const bytes = new Uint8Array(IMAGE_ID_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => IMAGE_ID_CHARS[b % IMAGE_ID_CHARS.length])
    .join("");
}

export const createImage = internalMutation({
  args: {
    imageId: v.string(),
    ownerId: v.optional(v.id("users")),
    workspaceId: v.id("workspaces"),
    storageId: v.id("_storage"),
    contentType: v.string(),
    byteSize: v.number(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    await ctx.db.insert("images", {
      imageId: args.imageId,
      ownerId: args.ownerId,
      workspaceId: args.workspaceId,
      storageId: args.storageId,
      contentType: args.contentType,
      byteSize: args.byteSize,
      createdAt: now,
      updatedAt: now,
      viewCount: 0,
    });
  },
});

export const getByImageId = internalQuery({
  args: { imageId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("images")
      .withIndex("by_imageId", (q) => q.eq("imageId", args.imageId))
      .unique();
  },
});

export const listUserImages = internalQuery({
  args: { ownerId: v.id("users") },
  handler: async (ctx, args) => {
    const images = await ctx.db
      .query("images")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", args.ownerId))
      .collect();

    return images
      .filter((image) => !image.deletedAt)
      .map((image) => ({
        imageId: image.imageId,
        contentType: image.contentType,
        byteSize: image.byteSize,
        createdAt: image.createdAt,
        updatedAt: image.updatedAt,
      }));
  },
});

export const listWorkspaceImages = internalQuery({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, args) => {
    const images = await ctx.db
      .query("images")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", args.workspaceId))
      .collect();

    return images
      .filter((image) => !image.deletedAt)
      .map((image) => ({
        imageId: image.imageId,
        contentType: image.contentType,
        byteSize: image.byteSize,
        createdAt: image.createdAt,
        updatedAt: image.updatedAt,
      }));
  },
});

export const softDeleteImage = internalMutation({
  args: {
    imageId: v.string(),
    ownerId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const image = await ctx.db
      .query("images")
      .withIndex("by_imageId", (q) => q.eq("imageId", args.imageId))
      .unique();

    if (!image || image.deletedAt) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Image not found" });
    }

    if (image.ownerId !== args.ownerId) {
      throw new ConvexError({ code: "FORBIDDEN", message: "Forbidden" });
    }

    await ctx.storage.delete(image.storageId);
    await ctx.db.patch(image._id, {
      deletedAt: Date.now(),
      updatedAt: Date.now(),
    });
  },
});

export const softDeleteImageInWorkspace = internalMutation({
  args: {
    imageId: v.string(),
    workspaceId: v.id("workspaces"),
  },
  handler: async (ctx, args) => {
    const image = await ctx.db
      .query("images")
      .withIndex("by_imageId", (q) => q.eq("imageId", args.imageId))
      .unique();

    if (!image || image.deletedAt) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Image not found" });
    }

    if (image.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "FORBIDDEN", message: "Forbidden" });
    }

    await ctx.storage.delete(image.storageId);
    await ctx.db.patch(image._id, {
      deletedAt: Date.now(),
      updatedAt: Date.now(),
    });
  },
});

export const recordImageView = internalMutation({
  args: { imageId: v.string(), imageSizeBytes: v.number() },
  handler: async (ctx, args) => {
    const image = await ctx.db
      .query("images")
      .withIndex("by_imageId", (q) => q.eq("imageId", args.imageId))
      .unique();

    if (!image || image.deletedAt) {
      return;
    }

    const now = Date.now();
    await ctx.db.patch(image._id, {
      viewCount: image.viewCount + 1,
      lastViewedAt: now,
    });

    await ctx.runMutation(internal.events.trackEvent, {
      type: "image_viewed",
      artifactId: args.imageId,
      metadata: mergeAnalyticsMetadata({
        source_surface: "public_image",
        actor_type: "anonymous_web",
        request_bytes: args.imageSizeBytes,
      }),
      timestamp: now,
    });
  },
});
