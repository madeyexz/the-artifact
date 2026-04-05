import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { mergeAnalyticsMetadata } from "./_lib/analytics";

const DATASET_ID_LENGTH = 8;
const DATASET_ID_CHARS =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

export const MAX_DATASET_PAYLOAD_SIZE = 256 * 1024;

export function generateDatasetId(): string {
  const bytes = new Uint8Array(DATASET_ID_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => DATASET_ID_CHARS[b % DATASET_ID_CHARS.length])
    .join("");
}

export const createDataset = internalMutation({
  args: {
    datasetId: v.string(),
    ownerId: v.optional(v.id("users")),
    workspaceId: v.id("workspaces"),
    name: v.string(),
    title: v.optional(v.string()),
    data: v.any(),
    byteSize: v.number(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("datasets")
      .withIndex("by_workspaceId_and_name", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("name", args.name),
      )
      .unique();

    if (existing && !existing.deletedAt) {
      throw new ConvexError({
        code: "CONFLICT",
        message: "Dataset name already exists",
      });
    }

    const now = Date.now();
    if (existing && existing.deletedAt) {
      await ctx.db.patch(existing._id, {
        datasetId: args.datasetId,
        ownerId: args.ownerId,
        title: args.title,
        data: args.data,
        byteSize: args.byteSize,
        deletedAt: undefined,
        updatedAt: now,
      });
      return;
    }

    await ctx.db.insert("datasets", {
      datasetId: args.datasetId,
      ownerId: args.ownerId,
      workspaceId: args.workspaceId,
      name: args.name,
      title: args.title,
      data: args.data,
      byteSize: args.byteSize,
      createdAt: now,
      updatedAt: now,
      viewCount: 0,
    });
  },
});

export const getByDatasetId = internalQuery({
  args: { datasetId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("datasets")
      .withIndex("by_datasetId", (q) => q.eq("datasetId", args.datasetId))
      .unique();
  },
});

export const getByWorkspaceIdAndName = internalQuery({
  args: {
    workspaceId: v.id("workspaces"),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("datasets")
      .withIndex("by_workspaceId_and_name", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("name", args.name),
      )
      .unique();
  },
});

export const listWorkspaceDatasets = internalQuery({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, args) => {
    const datasets = await ctx.db
      .query("datasets")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", args.workspaceId))
      .collect();

    return datasets
      .filter((dataset) => !dataset.deletedAt)
      .map((dataset) => ({
        datasetId: dataset.datasetId,
        name: dataset.name,
        title: dataset.title,
        byteSize: dataset.byteSize,
        createdAt: dataset.createdAt,
        updatedAt: dataset.updatedAt,
      }));
  },
});

export const updateDatasetInWorkspace = internalMutation({
  args: {
    name: v.string(),
    workspaceId: v.id("workspaces"),
    title: v.optional(v.string()),
    data: v.any(),
    byteSize: v.number(),
  },
  handler: async (ctx, args) => {
    const dataset = await ctx.db
      .query("datasets")
      .withIndex("by_workspaceId_and_name", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("name", args.name),
      )
      .unique();

    if (!dataset || dataset.deletedAt) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Dataset not found" });
    }

    await ctx.db.patch(dataset._id, {
      title: args.title,
      data: args.data,
      byteSize: args.byteSize,
      updatedAt: Date.now(),
    });

    return { datasetId: dataset.datasetId };
  },
});

export const softDeleteDatasetInWorkspace = internalMutation({
  args: {
    name: v.string(),
    workspaceId: v.id("workspaces"),
  },
  handler: async (ctx, args) => {
    const dataset = await ctx.db
      .query("datasets")
      .withIndex("by_workspaceId_and_name", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("name", args.name),
      )
      .unique();

    if (!dataset || dataset.deletedAt) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Dataset not found" });
    }

    await ctx.db.patch(dataset._id, {
      deletedAt: Date.now(),
      updatedAt: Date.now(),
    });
  },
});

export const recordDatasetView = internalMutation({
  args: { datasetId: v.string(), datasetSizeBytes: v.number() },
  handler: async (ctx, args) => {
    const dataset = await ctx.db
      .query("datasets")
      .withIndex("by_datasetId", (q) => q.eq("datasetId", args.datasetId))
      .unique();

    if (!dataset || dataset.deletedAt) {
      return;
    }

    const now = Date.now();
    await ctx.db.patch(dataset._id, {
      viewCount: dataset.viewCount + 1,
      lastViewedAt: now,
    });

    await ctx.runMutation(internal.events.trackEvent, {
      type: "dataset_viewed",
      artifactId: args.datasetId,
      metadata: mergeAnalyticsMetadata({
        source_surface: "public_dataset",
        actor_type: "anonymous_web",
        request_bytes: args.datasetSizeBytes,
        dataset_name: dataset.name,
      }),
      timestamp: now,
    });
  },
});
