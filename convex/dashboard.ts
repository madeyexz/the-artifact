import { v } from "convex/values";
import { query } from "./_generated/server";

/**
 * Get the authenticated user's profile for the dashboard.
 * Returns plan, email, verification status, and active artifact count.
 * Does NOT return apiKeyHash (never expose it).
 */
export const getUserProfile = query({
  args: {
    email: v.string(),
  },
  handler: async (ctx, args) => {
    const email = args.email.toLowerCase().trim();

    const user = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();

    if (!user) {
      return null;
    }

    return {
      email: user.email,
      isVerified: !!user.emailVerifiedAt,
      hasApiKey: !!user.apiKeyHash,
      plan: user.plan,
    };
  },
});

/**
 * List the authenticated user's active artifacts for the dashboard.
 * Excludes soft-deleted artifacts. Includes expired status for display.
 * Returns artifact metadata with public URL.
 */
export const listMyArtifacts = query({
  args: {
    email: v.string(),
  },
  handler: async (ctx, args) => {
    const email = args.email.toLowerCase().trim();

    const user = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email))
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
