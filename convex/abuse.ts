import { ConvexError, v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";

/**
 * Admin takedown: immediately hides an artifact by setting deletedAt.
 * Internal only — called by admin tooling or automated systems.
 *
 * - Sets deletedAt on the artifact so it returns 404 and is excluded from lists.
 * - Emits an "artifact_takedown" event.
 * - Throws ConvexError if artifact does not exist.
 * - Idempotent for already-deleted artifacts (updates deletedAt, still emits event).
 */
export const adminTakedown = internalMutation({
  args: {
    artifactId: v.string(),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const artifact = await ctx.db
      .query("artifacts")
      .withIndex("by_artifactId", (q) => q.eq("artifactId", args.artifactId))
      .unique();

    if (!artifact) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Artifact not found",
      });
    }

    const now = Date.now();

    // Set deletedAt (idempotent for already-deleted artifacts)
    if (!artifact.deletedAt) {
      await ctx.db.patch(artifact._id, {
        deletedAt: now,
      });
    }

    // Emit artifact_takedown event
    await ctx.runMutation(internal.events.trackEvent, {
      type: "artifact_takedown",
      artifactId: args.artifactId,
      metadata: {
        reason: args.reason,
        source_surface: "admin",
        actor_type: "system",
      },
      timestamp: now,
    });
  },
});

/**
 * Create an abuse report record. Internal only.
 *
 * - Stores the report with artifact ID, reporter info, reason, and timestamp.
 * - Handles non-existent artifact gracefully (creates report anyway — the artifact
 *   may have been deleted or may not exist, but we still want to log the report).
 */
export const createAbuseReport = internalMutation({
  args: {
    artifactId: v.string(),
    reporterEmail: v.string(),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    const reportId = await ctx.db.insert("abuseReports", {
      artifactId: args.artifactId,
      reporterEmail: args.reporterEmail,
      reason: args.reason,
      createdAt: now,
    });

    await ctx.runMutation(internal.events.trackEvent, {
      type: "abuse_report_submitted",
      artifactId: args.artifactId,
      metadata: {
        source_surface: "admin",
        actor_type: "system",
        reporter_email_domain: args.reporterEmail.split("@")[1] ?? undefined,
        reason: args.reason,
      },
      timestamp: now,
    });

    return reportId;
  },
});
