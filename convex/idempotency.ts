import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";

export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export const getIdempotencyRecord = internalQuery({
  args: {
    scopeKind: v.union(v.literal("ip"), v.literal("workspace")),
    scopeId: v.string(),
    method: v.string(),
    path: v.string(),
    idempotencyKey: v.string(),
  },
  handler: async (ctx, args) => {
    const record = await ctx.db
      .query("idempotencyRequests")
      .withIndex(
        "by_scopeKind_and_scopeId_and_method_and_path_and_idempotencyKey",
        (q) =>
          q
            .eq("scopeKind", args.scopeKind)
            .eq("scopeId", args.scopeId)
            .eq("method", args.method)
            .eq("path", args.path)
            .eq("idempotencyKey", args.idempotencyKey),
      )
      .unique();

    if (!record) {
      return null;
    }

    if (record.expiresAt <= Date.now()) {
      return null;
    }

    return record;
  },
});

export const putIdempotencyRecord = internalMutation({
  args: {
    scopeKind: v.union(v.literal("ip"), v.literal("workspace")),
    scopeId: v.string(),
    method: v.string(),
    path: v.string(),
    idempotencyKey: v.string(),
    requestHash: v.string(),
    responseStatus: v.number(),
    responseBody: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("idempotencyRequests")
      .withIndex(
        "by_scopeKind_and_scopeId_and_method_and_path_and_idempotencyKey",
        (q) =>
          q
            .eq("scopeKind", args.scopeKind)
            .eq("scopeId", args.scopeId)
            .eq("method", args.method)
            .eq("path", args.path)
            .eq("idempotencyKey", args.idempotencyKey),
      )
      .unique();

    if (existing && existing.expiresAt > Date.now()) {
      if (existing.requestHash !== args.requestHash) {
        throw new ConvexError({
          code: "CONFLICT",
          message: "Idempotency key reused with different request payload",
        });
      }

      return existing;
    }

    const now = Date.now();
    const expiresAt = now + IDEMPOTENCY_TTL_MS;

    if (existing) {
      await ctx.db.patch(existing._id, {
        requestHash: args.requestHash,
        responseStatus: args.responseStatus,
        responseBody: args.responseBody,
        createdAt: now,
        expiresAt,
      });
      return await ctx.db.get(existing._id);
    }

    const id = await ctx.db.insert("idempotencyRequests", {
      scopeKind: args.scopeKind,
      scopeId: args.scopeId,
      method: args.method,
      path: args.path,
      idempotencyKey: args.idempotencyKey,
      requestHash: args.requestHash,
      responseStatus: args.responseStatus,
      responseBody: args.responseBody,
      createdAt: now,
      expiresAt,
    });

    return await ctx.db.get(id);
  },
});
