import { ConvexError, v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { getCurrentIdentity, requireCurrentIdentity } from "./users";

async function getCurrentUserRecord(
  ctx: QueryCtx | MutationCtx,
  tokenIdentifier: string,
) {
  return await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", tokenIdentifier))
    .unique();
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

export const getUserProfile = query({
  args: {},
  handler: async (ctx) => {
    const identity = await getCurrentIdentity(ctx);
    if (!identity) {
      return null;
    }

    const user = await getCurrentUserRecord(ctx, identity.tokenIdentifier);

    return {
      email: user?.email ?? getIdentityEmail(identity),
      isVerified: true,
      hasApiKey: !!user?.apiKeyHash,
      plan: user?.plan ?? "free",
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

    const user = await getCurrentUserRecord(ctx, identity.tokenIdentifier);
    if (!user) {
      return [];
    }

    const artifacts = await ctx.db
      .query("artifacts")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", user._id))
      .collect();

    const siteUrl = process.env.CONVEX_SITE_URL || "";

    return artifacts
      .filter((artifact) => !artifact.deletedAt)
      .map((artifact) => ({
        artifactId: artifact.artifactId,
        url: `${siteUrl}/a/${artifact.artifactId}`,
        createdAt: artifact.createdAt,
        updatedAt: artifact.updatedAt,
        expiresAt: artifact.expiresAt,
        viewCount: artifact.viewCount,
        lastViewedAt: artifact.lastViewedAt,
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

export const deleteMyArtifact = mutation({
  args: {
    artifactId: v.string(),
  },
  handler: async (ctx, args) => {
    const identity = await requireCurrentIdentity(ctx);
    const user = await getCurrentUserRecord(ctx, identity.tokenIdentifier);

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
