import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { getCurrentIdentity, requireCurrentIdentity } from "./users";
import { artifactUrl } from "./_lib/urlUtils";
import { isStripeBillingConfigured } from "./_lib/billingConfig";

const MAX_DASHBOARD_ARTIFACTS = 100;

async function getCurrentUserRecord(ctx: QueryCtx | MutationCtx) {
  const userId = await getAuthUserId(ctx);
  if (!userId) {
    return null;
  }
  return await ctx.db.get(userId);
}

async function getDefaultWorkspaceState(
  ctx: QueryCtx,
  user: { defaultWorkspaceId?: Id<"workspaces">; apiKeyHash?: string | undefined },
) {
  const workspace = user.defaultWorkspaceId
    ? await ctx.db.get(user.defaultWorkspaceId)
    : null;

  const activeKey = workspace
    ? (
        await ctx.db
          .query("workspaceKeys")
          .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspace._id))
          .collect()
      ).find((key) => !key.revokedAt) ?? null
    : null;

  return {
    workspace,
    hasApiKey: !!activeKey || !!user.apiKeyHash,
  };
}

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

/**
 * Single query that returns both profile and artifacts for the dashboard,
 * resolving auth only once.
 */
export const getDashboardData = query({
  args: {},
  handler: async (ctx) => {
    const identity = await getCurrentIdentity(ctx);
    if (!identity) {
      return null;
    }

    const user = await getCurrentUserRecord(ctx);
    if (!user) {
      return {
        profile: {
          analyticsUserId: null,
          email: getIdentityEmail(identity),
          isVerified: true,
          hasApiKey: false,
          plan: "free" as const,
          billingConfigured: isStripeBillingConfigured(),
          needsSync: true,
          workspaceId: null,
          workspaceStatus: null,
        },
        artifacts: [],
      };
    }

    const siteUrl = process.env.CONVEX_SITE_URL || "";
    const workspaceState = await getDefaultWorkspaceState(ctx, user);

    const artifacts = await ctx.db
      .query("artifacts")
      .withIndex("by_ownerId_and_deletedAt", (q) =>
        q.eq("ownerId", user._id).eq("deletedAt", undefined),
      )
      .order("desc")
      .take(MAX_DASHBOARD_ARTIFACTS);

    return {
      profile: {
        analyticsUserId: user._id,
        email: user.email ?? getIdentityEmail(identity),
        isVerified: true,
        hasApiKey: workspaceState.hasApiKey,
        plan: user.plan ?? ("free" as const),
        billingConfigured: isStripeBillingConfigured(),
        needsSync: !user.createdAt || !user.email,
        workspaceId: workspaceState.workspace?.workspaceId ?? null,
        workspaceStatus: workspaceState.workspace?.status ?? null,
      },
      artifacts: artifacts.map((artifact) => ({
        artifactId: artifact.artifactId,
        title: artifact.title,
        url: artifactUrl(siteUrl, artifact.artifactId, artifact.title),
        createdAt: artifact.createdAt,
        updatedAt: artifact.updatedAt,
        expiresAt: artifact.expiresAt,
        viewCount: artifact.viewCount,
        lastViewedAt: artifact.lastViewedAt,
      })),
    };
  },
});

// Keep legacy queries for existing tests
export const getUserProfile = query({
  args: {},
  handler: async (ctx) => {
    const identity = await getCurrentIdentity(ctx);
    if (!identity) {
      return null;
    }

    const user = await getCurrentUserRecord(ctx);
    const workspaceState = user ? await getDefaultWorkspaceState(ctx, user) : null;

    return {
      analyticsUserId: user?._id ?? null,
      email: user?.email ?? getIdentityEmail(identity),
      isVerified: true,
      hasApiKey: workspaceState?.hasApiKey ?? !!user?.apiKeyHash,
      plan: user?.plan ?? "free",
      billingConfigured: isStripeBillingConfigured(),
      billingPortalUrl: undefined,
    };
  },
});

export const listMyArtifacts = query({
  args: {},
  handler: async (ctx) => {
    const identity = await getCurrentIdentity(ctx);
    if (!identity) {
      return [];
    }

    const user = await getCurrentUserRecord(ctx);
    if (!user) {
      return [];
    }

    const artifacts = await ctx.db
      .query("artifacts")
      .withIndex("by_ownerId_and_deletedAt", (q) =>
        q.eq("ownerId", user._id).eq("deletedAt", undefined),
      )
      .order("desc")
      .take(MAX_DASHBOARD_ARTIFACTS);

    const siteUrl = process.env.CONVEX_SITE_URL || "";

    return artifacts.map((artifact) => ({
      artifactId: artifact.artifactId,
      title: artifact.title,
      url: artifactUrl(siteUrl, artifact.artifactId, artifact.title),
      createdAt: artifact.createdAt,
      updatedAt: artifact.updatedAt,
      expiresAt: artifact.expiresAt,
      viewCount: artifact.viewCount,
      lastViewedAt: artifact.lastViewedAt,
    }));
  },
});

export const deleteMyArtifact = mutation({
  args: {
    artifactId: v.string(),
  },
  handler: async (ctx, args) => {
    const identity = await requireCurrentIdentity(ctx);
    const user = await getCurrentUserRecord(ctx);

    if (!user) {
      throw new ConvexError({ code: "UNAUTHORIZED", message: "Unauthorized" });
    }

    const artifact = await ctx.db
      .query("artifacts")
      .withIndex("by_artifactId", (q) => q.eq("artifactId", args.artifactId))
      .unique();

    if (!artifact || artifact.deletedAt) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Artifact not found",
      });
    }

    if (artifact.ownerId !== user._id) {
      throw new ConvexError({ code: "FORBIDDEN", message: "Forbidden" });
    }

    await ctx.db.patch(artifact._id, { deletedAt: Date.now() });
    return { artifactId: artifact.artifactId };
  },
});
