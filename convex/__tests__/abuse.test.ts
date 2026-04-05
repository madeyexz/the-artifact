import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import schema from "../schema";
import { modules } from "./test.setup";
import { internal } from "../_generated/api";

/**
 * Helper: create a verified user in the test DB.
 */
async function seedUser(
  t: ReturnType<typeof convexTest>,
  opts?: { email?: string },
) {
  const email = opts?.email ?? "test@example.com";
  const userId = await t.run(async (ctx) => {
    return await ctx.db.insert("users", {
      email,
      plan: "free",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  });
  return { userId };
}

/**
 * Helper: create an active artifact for a user.
 */
async function seedArtifact(
  t: ReturnType<typeof convexTest>,
  userId: any,
  artifactId: string = "testArt1",
) {
  const storageId = await t.run(async (ctx) => {
    return await ctx.storage.store(
      new Blob([`<html>test artifact</html>`], { type: "text/html" }),
    );
  });
  await t.run(async (ctx) => {
    await ctx.db.insert("artifacts", {
      artifactId,
      ownerId: userId,
      storageId,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      viewCount: 0,
    });
  });
  return { artifactId };
}

// --- Admin Takedown Tests ---
describe("Admin Takedown", () => {
  it("sets deletedAt on artifact immediately", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    await seedArtifact(t, userId, "takedown1");

    await t.mutation(internal.abuse.adminTakedown, {
      artifactId: "takedown1",
      reason: "Violation of terms",
    });

    // Verify artifact has deletedAt set
    const artifact = await t.run(async (ctx) => {
      return await ctx.db
        .query("artifacts")
        .withIndex("by_artifactId", (q) => q.eq("artifactId", "takedown1"))
        .unique();
    });
    expect(artifact).not.toBeNull();
    expect(artifact!.deletedAt).toBeDefined();
    expect(artifact!.deletedAt).toBeGreaterThan(0);
  });

  it("taken-down artifact returns 404 on public serving", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    await seedArtifact(t, userId, "takedown2");

    // Takedown the artifact
    await t.mutation(internal.abuse.adminTakedown, {
      artifactId: "takedown2",
      reason: "Spam content",
    });

    // Attempt to fetch — should redirect to not-found
    const response = await t.fetch("/a/takedown2", { method: "GET" });
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("/artifact-not-found");
  });

  it("taken-down artifact excluded from owner's artifact list", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    await seedArtifact(t, userId, "takedown3");
    await seedArtifact(t, userId, "active1");

    // Takedown one artifact
    await t.mutation(internal.abuse.adminTakedown, {
      artifactId: "takedown3",
      reason: "Inappropriate content",
    });

    // List user's artifacts — should only contain the active one
    const artifacts = await t.query(internal.artifacts.listUserArtifacts, {
      ownerId: userId,
    });
    expect(artifacts).toHaveLength(1);
    expect(artifacts[0].artifactId).toBe("active1");
  });

  it("taken-down artifact cannot be updated", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    await seedArtifact(t, userId, "takedown4");

    // Takedown
    await t.mutation(internal.abuse.adminTakedown, {
      artifactId: "takedown4",
      reason: "Malware",
    });

    // Attempt update — should throw NOT_FOUND
    const newStorageId = await t.run(async (ctx) => {
      return await ctx.storage.store(
        new Blob(["<html>updated</html>"], { type: "text/html" }),
      );
    });

    await expect(
      t.mutation(internal.artifacts.updateArtifact, {
        artifactId: "takedown4",
        ownerId: userId,
        newStorageId,
      }),
    ).rejects.toThrow();
  });

  it("emits artifact_takedown event with artifact ID", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    await seedArtifact(t, userId, "takedown5");

    await t.mutation(internal.abuse.adminTakedown, {
      artifactId: "takedown5",
      reason: "Phishing",
    });

    // Check events table
    const events = await t.run(async (ctx) => {
      return await ctx.db.query("events").collect();
    });
    const takedownEvent = events.find(
      (e) => e.type === "artifact_takedown",
    );
    expect(takedownEvent).toBeDefined();
    expect(takedownEvent!.artifactId).toBe("takedown5");
    expect(takedownEvent!.timestamp).toBeGreaterThan(0);
  });

  it("handles takedown of non-existent artifact gracefully", async () => {
    const t = convexTest(schema, modules);

    // Should throw or return an error, not crash
    await expect(
      t.mutation(internal.abuse.adminTakedown, {
        artifactId: "nonexistent",
        reason: "Test",
      }),
    ).rejects.toThrow();
  });

  it("handles takedown of already-deleted artifact gracefully", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    await seedArtifact(t, userId, "takedown6");

    // Soft-delete first
    await t.mutation(internal.artifacts.softDeleteArtifact, {
      artifactId: "takedown6",
      ownerId: userId,
    });

    // Admin takedown on already-deleted — should succeed without error
    // (idempotent for deleted artifacts)
    await t.mutation(internal.abuse.adminTakedown, {
      artifactId: "takedown6",
      reason: "Additional enforcement",
    });

    const artifact = await t.run(async (ctx) => {
      return await ctx.db
        .query("artifacts")
        .withIndex("by_artifactId", (q) => q.eq("artifactId", "takedown6"))
        .unique();
    });
    expect(artifact!.deletedAt).toBeDefined();
  });
});

// --- Abuse Report Tests ---
describe("Abuse Report", () => {
  it("creates an abuse report record", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    await seedArtifact(t, userId, "reported1");

    await t.mutation(internal.abuse.createAbuseReport, {
      artifactId: "reported1",
      reporterEmail: "reporter@example.com",
      reason: "This contains harmful content",
    });

    const reports = await t.run(async (ctx) => {
      return await ctx.db.query("abuseReports").collect();
    });
    expect(reports).toHaveLength(1);
    expect(reports[0].artifactId).toBe("reported1");
    expect(reports[0].reporterEmail).toBe("reporter@example.com");
    expect(reports[0].reason).toBe("This contains harmful content");
    expect(reports[0].createdAt).toBeGreaterThan(0);
  });

  it("handles report for non-existent artifact gracefully (no crash)", async () => {
    const t = convexTest(schema, modules);

    // Should succeed without crashing — creates a report even for non-existent artifact
    await t.mutation(internal.abuse.createAbuseReport, {
      artifactId: "nonexistent_artifact",
      reporterEmail: "reporter@example.com",
      reason: "Broken link or suspicious content",
    });

    const reports = await t.run(async (ctx) => {
      return await ctx.db.query("abuseReports").collect();
    });
    expect(reports).toHaveLength(1);
    expect(reports[0].artifactId).toBe("nonexistent_artifact");
  });

  it("stores timestamp on abuse report", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    await seedArtifact(t, userId, "reported2");

    const before = Date.now();
    await t.mutation(internal.abuse.createAbuseReport, {
      artifactId: "reported2",
      reporterEmail: "reporter2@example.com",
      reason: "Spam",
    });
    const after = Date.now();

    const reports = await t.run(async (ctx) => {
      return await ctx.db.query("abuseReports").collect();
    });
    expect(reports[0].createdAt).toBeGreaterThanOrEqual(before);
    expect(reports[0].createdAt).toBeLessThanOrEqual(after);
  });

  it("allows multiple reports for the same artifact", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    await seedArtifact(t, userId, "reported3");

    await t.mutation(internal.abuse.createAbuseReport, {
      artifactId: "reported3",
      reporterEmail: "reporter1@example.com",
      reason: "Inappropriate",
    });
    await t.mutation(internal.abuse.createAbuseReport, {
      artifactId: "reported3",
      reporterEmail: "reporter2@example.com",
      reason: "Also inappropriate",
    });

    const reports = await t.run(async (ctx) => {
      return await ctx.db.query("abuseReports").collect();
    });
    expect(reports).toHaveLength(2);
  });
});

// --- Full lifecycle: report → takedown → 404 ---
describe("Abuse Report → Admin Takedown → 404", () => {
  it("full lifecycle: report → takedown → artifact returns 404 and excluded from list", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    await seedArtifact(t, userId, "lifecycle1");

    // 1. Report abuse
    await t.mutation(internal.abuse.createAbuseReport, {
      artifactId: "lifecycle1",
      reporterEmail: "whistleblower@example.com",
      reason: "Malicious content",
    });

    // 2. Admin takedown
    await t.mutation(internal.abuse.adminTakedown, {
      artifactId: "lifecycle1",
      reason: "Confirmed abuse report",
    });

    // 3. Artifact redirects to not-found
    const response = await t.fetch("/a/lifecycle1", { method: "GET" });
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("/artifact-not-found");

    // 4. Artifact excluded from owner's list
    const artifacts = await t.query(internal.artifacts.listUserArtifacts, {
      ownerId: userId,
    });
    expect(artifacts).toHaveLength(0);
  });
});
