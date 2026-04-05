import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { mergeAnalyticsMetadata } from "./_lib/analytics";

const CSV_FILE_ID_LENGTH = 8;
const CSV_FILE_ID_CHARS =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

export const MAX_CSV_FILE_SIZE = 256 * 1024;

export function generateCsvFileId(): string {
  const bytes = new Uint8Array(CSV_FILE_ID_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => CSV_FILE_ID_CHARS[b % CSV_FILE_ID_CHARS.length])
    .join("");
}

export const createCsvFile = internalMutation({
  args: {
    csvFileId: v.string(),
    ownerId: v.optional(v.id("users")),
    workspaceId: v.id("workspaces"),
    title: v.optional(v.string()),
    content: v.string(),
    byteSize: v.number(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    await ctx.db.insert("csvFiles", {
      csvFileId: args.csvFileId,
      ownerId: args.ownerId,
      workspaceId: args.workspaceId,
      title: args.title,
      content: args.content,
      byteSize: args.byteSize,
      createdAt: now,
      updatedAt: now,
      viewCount: 0,
    });
  },
});

export const getByCsvFileId = internalQuery({
  args: { csvFileId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("csvFiles")
      .withIndex("by_csvFileId", (q) => q.eq("csvFileId", args.csvFileId))
      .unique();
  },
});

export const listWorkspaceCsvFiles = internalQuery({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, args) => {
    const files = await ctx.db
      .query("csvFiles")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", args.workspaceId))
      .collect();

    return files
      .filter((file) => !file.deletedAt)
      .map((file) => ({
        csvFileId: file.csvFileId,
        title: file.title,
        byteSize: file.byteSize,
        createdAt: file.createdAt,
        updatedAt: file.updatedAt,
      }));
  },
});

export const recordCsvFileView = internalMutation({
  args: { csvFileId: v.string(), csvSizeBytes: v.number() },
  handler: async (ctx, args) => {
    const file = await ctx.db
      .query("csvFiles")
      .withIndex("by_csvFileId", (q) => q.eq("csvFileId", args.csvFileId))
      .unique();

    if (!file || file.deletedAt) {
      return;
    }

    const now = Date.now();
    await ctx.db.patch(file._id, {
      viewCount: file.viewCount + 1,
      lastViewedAt: now,
    });

    await ctx.runMutation(internal.events.trackEvent, {
      type: "csv_file_viewed",
      artifactId: args.csvFileId,
      metadata: mergeAnalyticsMetadata({
        source_surface: "public_csv_file",
        actor_type: "anonymous_web",
        request_bytes: args.csvSizeBytes,
      }),
      timestamp: now,
    });
  },
});

export const updateCsvFileInWorkspace = internalMutation({
  args: {
    csvFileId: v.string(),
    workspaceId: v.id("workspaces"),
    title: v.optional(v.string()),
    content: v.string(),
    byteSize: v.number(),
  },
  handler: async (ctx, args) => {
    const file = await ctx.db
      .query("csvFiles")
      .withIndex("by_csvFileId", (q) => q.eq("csvFileId", args.csvFileId))
      .unique();

    if (!file || file.deletedAt) {
      throw new ConvexError({ code: "NOT_FOUND", message: "CSV file not found" });
    }

    if (file.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "FORBIDDEN", message: "Forbidden" });
    }

    await ctx.db.patch(file._id, {
      title: args.title,
      content: args.content,
      byteSize: args.byteSize,
      updatedAt: Date.now(),
    });
  },
});

export const softDeleteCsvFileInWorkspace = internalMutation({
  args: {
    csvFileId: v.string(),
    workspaceId: v.id("workspaces"),
  },
  handler: async (ctx, args) => {
    const file = await ctx.db
      .query("csvFiles")
      .withIndex("by_csvFileId", (q) => q.eq("csvFileId", args.csvFileId))
      .unique();

    if (!file || file.deletedAt) {
      throw new ConvexError({ code: "NOT_FOUND", message: "CSV file not found" });
    }

    if (file.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "FORBIDDEN", message: "Forbidden" });
    }

    await ctx.db.patch(file._id, {
      deletedAt: Date.now(),
      updatedAt: Date.now(),
    });
  },
});
