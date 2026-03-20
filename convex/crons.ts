import { cronJobs } from "convex/server";
import { internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";

/**
 * Clean up expired artifacts by marking them as deleted.
 * Finds artifacts where expiresAt is in the past and deletedAt is not set,
 * then sets deletedAt to the current time.
 *
 * This is designed to run as a cron job every 5 minutes.
 * The serving endpoint already checks expiresAt, so this is a cleanup/hygiene step.
 */
export const cleanupExpiredArtifacts = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();

    // Query all artifacts and filter for expired, non-deleted ones.
    // We use .take() with a reasonable batch size to stay within transaction limits.
    const artifacts = await ctx.db.query("artifacts").take(500);

    let cleanedCount = 0;
    for (const artifact of artifacts) {
      if (
        artifact.expiresAt &&
        artifact.expiresAt <= now &&
        !artifact.deletedAt
      ) {
        await ctx.db.patch(artifact._id, { deletedAt: now });
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      console.log(`[Cron] Cleaned up ${cleanedCount} expired artifact(s)`);
    }
  },
});

const crons = cronJobs();

// Run cleanup every 5 minutes to mark expired artifacts as deleted
crons.interval(
  "cleanup expired artifacts",
  { minutes: 5 },
  internal.crons.cleanupExpiredArtifacts,
  {},
);

export default crons;
