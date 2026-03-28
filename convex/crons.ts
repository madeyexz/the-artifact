import { cronJobs } from "convex/server";
import { internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";

/**
 * Clean up expired artifacts by marking them as deleted.
 * Finds artifacts where expiresAt is in the past and deletedAt is not set,
 * then sets deletedAt to the current time.
 *
 * Uses cursor-based pagination to process ALL expired artifacts,
 * not just the first batch. Processes 500 at a time until no more remain.
 *
 * This is designed to run as a cron job every 5 minutes.
 * The serving endpoint already checks expiresAt, so this is a cleanup/hygiene step.
 */
export const cleanupExpiredArtifacts = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    let cleanedCount = 0;
    let cursor: string | null = null;
    let isDone = false;

    // Paginate through ALL artifacts, processing 500 at a time
    while (!isDone) {
      const result = await ctx.db
        .query("artifacts")
        .paginate({ numItems: 500, cursor });

      for (const artifact of result.page) {
        if (
          artifact.expiresAt &&
          artifact.expiresAt <= now &&
          !artifact.deletedAt
        ) {
          await ctx.db.patch(artifact._id, { deletedAt: now });
          cleanedCount++;
        }
      }

      isDone = result.isDone;
      cursor = result.continueCursor;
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

crons.interval(
  "cleanup expired unclaimed workspaces",
  { hours: 1 },
  internal.workspaces.cleanupExpiredUnclaimedWorkspaces,
  {},
);

export default crons;
