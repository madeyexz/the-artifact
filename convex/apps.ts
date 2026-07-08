import { ConvexError } from "convex/values";
import { v } from "convex/values";
import { internalMutation, internalQuery, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { FREE_TIER_ARTIFACT_LIMIT } from "./artifacts";
import {
  buildUserActorId,
  mergeAnalyticsMetadata,
} from "./_lib/analytics";
import { quotaExceededMessage } from "./_lib/billingMessages";

const APP_ID_LENGTH = 8;
const APP_ID_CHARS =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/** Max app spec size: 512KB (safety margin below Convex 1MB doc limit) */
export const MAX_APP_SPEC_SIZE = 512 * 1024;

export function generateAppId(): string {
  const bytes = new Uint8Array(APP_ID_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => APP_ID_CHARS[b % APP_ID_CHARS.length])
    .join("");
}

/**
 * Create an app record with transactional quota check.
 * Quota is shared with artifacts (combined count).
 */
export const createApp = internalMutation({
  args: {
    appId: v.string(),
    ownerId: v.optional(v.id("users")),
    workspaceId: v.id("workspaces"),
    spec: v.any(),
    title: v.optional(v.string()),
    byteSize: v.optional(v.number()),
    expiresAt: v.optional(v.number()),
    plan: v.string(),
  },
  handler: async (ctx, args) => {
    const [existingApps, existingArtifacts] = args.ownerId
      ? await Promise.all([
          ctx.db
            .query("apps")
            .withIndex("by_ownerId", (q) => q.eq("ownerId", args.ownerId!))
            .take(1),
          ctx.db
            .query("artifacts")
            .withIndex("by_ownerId", (q) => q.eq("ownerId", args.ownerId!))
            .take(1),
        ])
      : await Promise.all([
          ctx.db
            .query("apps")
            .withIndex("by_workspaceId", (q) => q.eq("workspaceId", args.workspaceId))
            .take(1),
          ctx.db
            .query("artifacts")
            .withIndex("by_workspaceId", (q) => q.eq("workspaceId", args.workspaceId))
            .take(1),
        ]);
    const isFirstAppCreated =
      existingApps.length === 0 && existingArtifacts.length === 0;

    // Transactional quota check: count apps + artifacts together
    if (args.plan === "free") {
      const now = Date.now();

      const [apps, artifacts] = args.ownerId
        ? await Promise.all([
            ctx.db
              .query("apps")
              .withIndex("by_ownerId", (q) => q.eq("ownerId", args.ownerId!))
              .collect(),
            ctx.db
              .query("artifacts")
              .withIndex("by_ownerId", (q) => q.eq("ownerId", args.ownerId!))
              .collect(),
          ])
        : await Promise.all([
            ctx.db
              .query("apps")
              .withIndex("by_workspaceId", (q) => q.eq("workspaceId", args.workspaceId))
              .collect(),
            ctx.db
              .query("artifacts")
              .withIndex("by_workspaceId", (q) => q.eq("workspaceId", args.workspaceId))
              .collect(),
          ]);
      const activeApps = apps.filter(
        (a) => !a.deletedAt && (!a.expiresAt || a.expiresAt > now),
      ).length;

      const activeArtifacts = artifacts.filter(
        (a) => !a.deletedAt && (!a.expiresAt || a.expiresAt > now),
      ).length;

      if (activeApps + activeArtifacts >= FREE_TIER_ARTIFACT_LIMIT) {
        throw new ConvexError({
          code: "QUOTA_EXCEEDED",
          message: quotaExceededMessage("apps"),
        });
      }
    }

    const now = Date.now();
    await ctx.db.insert("apps", {
      appId: args.appId,
      ownerId: args.ownerId,
      workspaceId: args.workspaceId,
      spec: args.spec,
      title: args.title,
      byteSize: args.byteSize,
      createdAt: now,
      updatedAt: now,
      expiresAt: args.expiresAt,
      viewCount: 0,
    });

    return { isFirstAppCreated };
  },
});

export const getByAppId = internalQuery({
  args: { appId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("apps")
      .withIndex("by_appId", (q) => q.eq("appId", args.appId))
      .unique();
  },
});

/**
 * Get just the spec for an app. Public query used by Next.js SSR via fetchQuery.
 */
export const getAppSpec = query({
  args: { appId: v.string() },
  handler: async (ctx, args) => {
    const app = await ctx.db
      .query("apps")
      .withIndex("by_appId", (q) => q.eq("appId", args.appId))
      .unique();
    if (!app || app.deletedAt) return null;
    if (app.expiresAt && app.expiresAt <= Date.now()) return null;
    return { spec: app.spec, title: app.title };
  },
});

export const updateApp = internalMutation({
  args: {
    appId: v.string(),
    ownerId: v.id("users"),
    spec: v.any(),
    title: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const app = await ctx.db
      .query("apps")
      .withIndex("by_appId", (q) => q.eq("appId", args.appId))
      .unique();

    if (!app || app.deletedAt) {
      throw new ConvexError({ code: "NOT_FOUND", message: "App not found" });
    }
    if (app.ownerId !== args.ownerId) {
      throw new ConvexError({ code: "FORBIDDEN", message: "Forbidden" });
    }

    const patch: Record<string, unknown> = {
      spec: args.spec,
      updatedAt: Date.now(),
    };
    if (args.title !== undefined) {
      patch.title = args.title;
    }
    await ctx.db.patch(app._id, patch);

    return { appId: app.appId };
  },
});

export const updateAppInWorkspace = internalMutation({
  args: {
    appId: v.string(),
    workspaceId: v.id("workspaces"),
    spec: v.any(),
    title: v.optional(v.string()),
    byteSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const app = await ctx.db
      .query("apps")
      .withIndex("by_appId", (q) => q.eq("appId", args.appId))
      .unique();

    if (!app || app.deletedAt) {
      throw new ConvexError({ code: "NOT_FOUND", message: "App not found" });
    }
    if (app.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "FORBIDDEN", message: "Forbidden" });
    }

    const patch: Record<string, unknown> = {
      spec: args.spec,
      updatedAt: Date.now(),
    };
    if (args.title !== undefined) {
      patch.title = args.title;
    }
    if (args.byteSize !== undefined) {
      patch.byteSize = args.byteSize;
    }
    await ctx.db.patch(app._id, patch);

    return { appId: app.appId };
  },
});

export const listUserApps = internalQuery({
  args: { ownerId: v.id("users") },
  handler: async (ctx, args) => {
    const now = Date.now();
    const apps = await ctx.db
      .query("apps")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", args.ownerId))
      .collect();

    return apps
      .filter((a) => !a.deletedAt && (!a.expiresAt || a.expiresAt > now))
      .map((a) => ({
        appId: a.appId,
        title: a.title,
        routes: Object.keys((a.spec as Record<string, unknown>)?.routes ?? {}),
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
      }));
  },
});

export const listWorkspaceApps = internalQuery({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, args) => {
    const now = Date.now();
    const apps = await ctx.db
      .query("apps")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", args.workspaceId))
      .collect();

    return apps
      .filter((app) => !app.deletedAt && (!app.expiresAt || app.expiresAt > now))
      .map((app) => ({
        appId: app.appId,
        title: app.title,
        routes: Object.keys((app.spec as Record<string, unknown>)?.routes ?? {}),
        byteSize: app.byteSize,
        createdAt: app.createdAt,
        updatedAt: app.updatedAt,
      }));
  },
});

export const softDeleteApp = internalMutation({
  args: {
    appId: v.string(),
    ownerId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const app = await ctx.db
      .query("apps")
      .withIndex("by_appId", (q) => q.eq("appId", args.appId))
      .unique();

    if (!app || app.deletedAt) {
      throw new ConvexError({ code: "NOT_FOUND", message: "App not found" });
    }
    if (app.ownerId !== args.ownerId) {
      throw new ConvexError({ code: "FORBIDDEN", message: "Forbidden" });
    }

    await ctx.db.patch(app._id, { deletedAt: Date.now() });
    return { appId: app.appId };
  },
});

export const softDeleteAppInWorkspace = internalMutation({
  args: {
    appId: v.string(),
    workspaceId: v.id("workspaces"),
  },
  handler: async (ctx, args) => {
    const app = await ctx.db
      .query("apps")
      .withIndex("by_appId", (q) => q.eq("appId", args.appId))
      .unique();

    if (!app || app.deletedAt) {
      throw new ConvexError({ code: "NOT_FOUND", message: "App not found" });
    }
    if (app.workspaceId !== args.workspaceId) {
      throw new ConvexError({ code: "FORBIDDEN", message: "Forbidden" });
    }

    await ctx.db.patch(app._id, { deletedAt: Date.now() });
    return { appId: app.appId };
  },
});

export const recordAppView = internalMutation({
  args: { appId: v.string() },
  handler: async (ctx, args) => {
    const app = await ctx.db
      .query("apps")
      .withIndex("by_appId", (q) => q.eq("appId", args.appId))
      .unique();

    if (!app) return;

    const now = Date.now();
    await ctx.db.patch(app._id, {
      viewCount: app.viewCount + 1,
      lastViewedAt: now,
    });

    await ctx.runMutation(internal.events.trackEvent, {
      type: "app_viewed",
      artifactId: args.appId,
      metadata: mergeAnalyticsMetadata({
        source_surface: "public_app",
        actor_type: "anonymous_web",
      }),
      timestamp: now,
    });
  },
});
