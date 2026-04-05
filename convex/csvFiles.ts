import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";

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
