import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import schema from "./schema";
import { modules } from "./test.setup";
import { api } from "./_generated/api";
import { hashApiKey } from "./auth";

/**
 * Helper: create a verified user with a session token in the test DB.
 */
async function seedUser(
  t: ReturnType<typeof convexTest>,
  opts?: { plan?: "free" | "pro"; email?: string; sessionToken?: string },
) {
  const plan = opts?.plan ?? "free";
  const email = opts?.email ?? "dash-test@example.com";
  const sessionToken = opts?.sessionToken ?? "session_" + Math.random().toString(36).slice(2);
  const apiKey = `msa_${email.replace(/[^a-z0-9]/g, "").padEnd(64, "a").slice(0, 64)}`;
  const apiKeyHash = await hashApiKey(apiKey);

  const userId = await t.run(async (ctx) => {
    return await ctx.db.insert("users", {
      email,
      emailVerifiedAt: Date.now(),
      apiKeyHash,
      sessionToken,
      plan,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  });

  return { userId, sessionToken, apiKey };
}

/**
 * Helper: create an artifact directly in the DB.
 */
async function seedArtifact(
  t: ReturnType<typeof convexTest>,
  userId: any,
  opts?: {
    artifactId?: string;
    viewCount?: number;
    lastViewedAt?: number;
    expiresAt?: number;
    deletedAt?: number;
  },
) {
  const artifactId =
    opts?.artifactId ?? `art${Math.random().toString(36).slice(2, 10)}`;

  const storageId = await t.run(async (ctx) => {
    return await ctx.storage.store(
      new Blob(["<h1>Test</h1>"], { type: "text/html" }),
    );
  });

  await t.run(async (ctx) => {
    await ctx.db.insert("artifacts", {
      artifactId,
      ownerId: userId,
      storageId,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      viewCount: opts?.viewCount ?? 0,
      lastViewedAt: opts?.lastViewedAt,
      expiresAt: opts?.expiresAt,
      deletedAt: opts?.deletedAt,
    });
  });

  return { artifactId };
}

// ==========================================
// listMyArtifacts
// ==========================================
describe("listMyArtifacts", () => {
  it("returns viewCount and lastViewedAt for each artifact", async () => {
    const t = convexTest(schema, modules);
    const { userId, sessionToken } = await seedUser(t);
    const now = Date.now();
    await seedArtifact(t, userId, {
      artifactId: "view-test",
      viewCount: 42,
      lastViewedAt: now,
    });

    const result = await t.query(api.dashboard.listMyArtifacts, {
      sessionToken,
    });

    expect(result).toHaveLength(1);
    expect(result[0].viewCount).toBe(42);
    expect(result[0].lastViewedAt).toBe(now);
  });

  it("returns viewCount 0 and undefined lastViewedAt for never-viewed artifact", async () => {
    const t = convexTest(schema, modules);
    const { userId, sessionToken } = await seedUser(t);
    await seedArtifact(t, userId, { artifactId: "no-views" });

    const result = await t.query(api.dashboard.listMyArtifacts, {
      sessionToken,
    });

    expect(result).toHaveLength(1);
    expect(result[0].viewCount).toBe(0);
    expect(result[0].lastViewedAt).toBeUndefined();
  });

  it("excludes soft-deleted artifacts", async () => {
    const t = convexTest(schema, modules);
    const { userId, sessionToken } = await seedUser(t);
    await seedArtifact(t, userId, { artifactId: "active-1" });
    await seedArtifact(t, userId, {
      artifactId: "deleted-1",
      deletedAt: Date.now(),
    });

    const result = await t.query(api.dashboard.listMyArtifacts, {
      sessionToken,
    });

    expect(result).toHaveLength(1);
    expect(result[0].artifactId).toBe("active-1");
  });

  it("includes expired artifacts for display", async () => {
    const t = convexTest(schema, modules);
    const { userId, sessionToken } = await seedUser(t);
    await seedArtifact(t, userId, {
      artifactId: "expired-1",
      expiresAt: Date.now() - 1000,
    });

    const result = await t.query(api.dashboard.listMyArtifacts, {
      sessionToken,
    });

    expect(result).toHaveLength(1);
    expect(result[0].artifactId).toBe("expired-1");
  });

  it("returns empty array for unknown session token", async () => {
    const t = convexTest(schema, modules);
    const result = await t.query(api.dashboard.listMyArtifacts, {
      sessionToken: "nonexistent",
    });

    expect(result).toEqual([]);
  });
});

// ==========================================
// deleteMyArtifact
// ==========================================
describe("deleteMyArtifact", () => {
  it("soft-deletes an artifact owned by the session user", async () => {
    const t = convexTest(schema, modules);
    const { userId, sessionToken } = await seedUser(t);
    await seedArtifact(t, userId, { artifactId: "to-delete" });

    const result = await t.mutation(api.dashboard.deleteMyArtifact, {
      sessionToken,
      artifactId: "to-delete",
    });

    expect(result).toEqual({ artifactId: "to-delete" });

    // Verify it's soft-deleted in DB
    const artifacts = await t.run(async (ctx) => {
      return await ctx.db
        .query("artifacts")
        .withIndex("by_artifactId", (q) => q.eq("artifactId", "to-delete"))
        .unique();
    });
    expect(artifacts?.deletedAt).toBeDefined();
  });

  it("throws error for invalid session token", async () => {
    const t = convexTest(schema, modules);

    await expect(
      t.mutation(api.dashboard.deleteMyArtifact, {
        sessionToken: "invalid",
        artifactId: "any",
      }),
    ).rejects.toThrow();
  });

  it("throws error when artifact not found", async () => {
    const t = convexTest(schema, modules);
    const { sessionToken } = await seedUser(t);

    await expect(
      t.mutation(api.dashboard.deleteMyArtifact, {
        sessionToken,
        artifactId: "nonexistent",
      }),
    ).rejects.toThrow();
  });

  it("throws error when artifact owned by different user", async () => {
    const t = convexTest(schema, modules);
    const { userId: otherUserId } = await seedUser(t, {
      email: "other@example.com",
    });
    const { sessionToken } = await seedUser(t, {
      email: "me@example.com",
    });
    await seedArtifact(t, otherUserId, { artifactId: "not-mine" });

    await expect(
      t.mutation(api.dashboard.deleteMyArtifact, {
        sessionToken,
        artifactId: "not-mine",
      }),
    ).rejects.toThrow();
  });

  it("throws error when artifact already deleted", async () => {
    const t = convexTest(schema, modules);
    const { userId, sessionToken } = await seedUser(t);
    await seedArtifact(t, userId, {
      artifactId: "already-gone",
      deletedAt: Date.now(),
    });

    await expect(
      t.mutation(api.dashboard.deleteMyArtifact, {
        sessionToken,
        artifactId: "already-gone",
      }),
    ).rejects.toThrow();
  });

  it("no longer appears in listMyArtifacts after deletion", async () => {
    const t = convexTest(schema, modules);
    const { userId, sessionToken } = await seedUser(t);
    await seedArtifact(t, userId, { artifactId: "will-vanish" });

    // Verify it's listed
    const before = await t.query(api.dashboard.listMyArtifacts, {
      sessionToken,
    });
    expect(before).toHaveLength(1);

    // Delete
    await t.mutation(api.dashboard.deleteMyArtifact, {
      sessionToken,
      artifactId: "will-vanish",
    });

    // Verify it's gone
    const after = await t.query(api.dashboard.listMyArtifacts, {
      sessionToken,
    });
    expect(after).toHaveLength(0);
  });
});
