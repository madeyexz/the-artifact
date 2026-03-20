import { v } from "convex/values";
import { query, internalQuery } from "./_generated/server";

/**
 * Get the authenticated user's profile for the dashboard.
 * Validates session token server-side to identify the user.
 * Returns plan, email, verification status.
 * Does NOT return apiKeyHash (never expose it).
 */
export const getUserProfile = query({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_sessionToken", (q) => q.eq("sessionToken", args.sessionToken))
      .unique();

    if (!user) {
      return null;
    }

    return {
      email: user.email,
      isVerified: !!user.emailVerifiedAt,
      hasApiKey: !!user.apiKeyHash,
      plan: user.plan,
      billingPortalUrl: user.plan === "pro" ? user.lemonSqueezyCustomerPortalUrl : undefined,
    };
  },
});

/**
 * List the authenticated user's active artifacts for the dashboard.
 * Validates session token server-side to identify the user.
 * Excludes soft-deleted artifacts. Includes expired status for display.
 * Returns artifact metadata with public URL.
 */
export const listMyArtifacts = query({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_sessionToken", (q) => q.eq("sessionToken", args.sessionToken))
      .unique();

    if (!user) {
      return [];
    }

    const artifacts = await ctx.db
      .query("artifacts")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", user._id))
      .collect();

    const siteUrl = process.env.CONVEX_SITE_URL || "";

    // Filter out soft-deleted artifacts, but include expired ones (marked as expired)
    return artifacts
      .filter((a) => !a.deletedAt)
      .map((a) => ({
        artifactId: a.artifactId,
        url: `${siteUrl}/a/${a.artifactId}`,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
        expiresAt: a.expiresAt,
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * Internal query to get user by session token.
 * Used by dashboardActions to validate session before creating checkout.
 */
export const getUserBySession = internalQuery({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_sessionToken", (q) => q.eq("sessionToken", args.sessionToken))
      .unique();

    if (!user) {
      return null;
    }

    return {
      _id: user._id,
      email: user.email,
      plan: user.plan,
    };
  },
});
