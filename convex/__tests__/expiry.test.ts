import { convexTest } from "convex-test";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import schema from "../schema";
import { modules } from "./test.setup";
import { hashApiKey } from "../_lib/apiKeyUtils";
import { FREE_TIER_ARTIFACT_LIMIT, FREE_TIER_TTL_MS } from "../artifacts";
import { internal } from "../_generated/api";

/**
 * Helper: create a verified user with an API key in the test DB.
 */
async function seedUser(
  t: ReturnType<typeof convexTest>,
  opts?: { plan?: "free" | "pro"; email?: string },
) {
  const plan = opts?.plan ?? "free";
  const email = opts?.email ?? "test@example.com";
  const apiKey = `artifact_${"a".repeat(64)}`;
  const apiKeyHash = await hashApiKey(apiKey);

  const userId = await t.run(async (ctx) => {
    return await ctx.db.insert("users", {
      email,
      apiKeyHash,
      plan,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  });

  return { userId, apiKey, apiKeyHash };
}

/**
 * Helper: create an artifact directly in the DB.
 */
async function seedArtifact(
  t: ReturnType<typeof convexTest>,
  userId: any,
  opts?: {
    artifactId?: string;
    html?: string;
    expiresAt?: number;
    deletedAt?: number;
  },
) {
  const artifactId = opts?.artifactId ?? `art${Date.now()}${Math.random()}`;
  const html = opts?.html ?? "<h1>Hello World</h1>";

  const storageId = await t.run(async (ctx) => {
    return await ctx.storage.store(
      new Blob([html], { type: "text/html" }),
    );
  });

  const docId = await t.run(async (ctx) => {
    return await ctx.db.insert("artifacts", {
      artifactId,
      ownerId: userId,
      storageId,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      expiresAt: opts?.expiresAt,
      deletedAt: opts?.deletedAt,
      viewCount: 0,
    });
  });

  return { artifactId, storageId, docId };
}

describe("Artifact Expiry — cleanupExpiredArtifacts", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("marks expired artifacts with deletedAt", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);

    // Create an artifact that expired 1 hour ago
    const { docId } = await seedArtifact(t, userId, {
      artifactId: "expired1",
      expiresAt: Date.now() - 60 * 60 * 1000,
    });

    // Run the cleanup mutation
    await t.mutation(internal.crons.cleanupExpiredArtifacts, {});

    // Verify it now has deletedAt
    const artifact = await t.run(async (ctx) => {
      return await ctx.db.get(docId);
    });
    expect(artifact).not.toBeNull();
    expect(artifact!.deletedAt).toBeDefined();
    expect(artifact!.deletedAt).toBeGreaterThan(0);
  });

  it("does not mark non-expired artifacts", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);

    // Create an artifact that expires in the future
    const { docId } = await seedArtifact(t, userId, {
      artifactId: "active1",
      expiresAt: Date.now() + 12 * 60 * 60 * 1000, // 12 hours from now
    });

    // Run the cleanup mutation
    await t.mutation(internal.crons.cleanupExpiredArtifacts, {});

    // Verify it still has no deletedAt
    const artifact = await t.run(async (ctx) => {
      return await ctx.db.get(docId);
    });
    expect(artifact).not.toBeNull();
    expect(artifact!.deletedAt).toBeUndefined();
  });

  it("does not touch artifacts without expiresAt (pro users)", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t, { plan: "pro" });

    // Create an artifact with no expiresAt
    const { docId } = await seedArtifact(t, userId, {
      artifactId: "proart1",
    });

    // Run the cleanup mutation
    await t.mutation(internal.crons.cleanupExpiredArtifacts, {});

    // Verify it's unchanged
    const artifact = await t.run(async (ctx) => {
      return await ctx.db.get(docId);
    });
    expect(artifact).not.toBeNull();
    expect(artifact!.deletedAt).toBeUndefined();
  });

  it("does not re-mark already deleted expired artifacts", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);

    const deletedTime = Date.now() - 2 * 60 * 60 * 1000; // deleted 2 hours ago
    const { docId } = await seedArtifact(t, userId, {
      artifactId: "alreadydeleted",
      expiresAt: Date.now() - 3 * 60 * 60 * 1000, // expired 3 hours ago
      deletedAt: deletedTime,
    });

    // Run the cleanup mutation
    await t.mutation(internal.crons.cleanupExpiredArtifacts, {});

    // Verify deletedAt hasn't changed
    const artifact = await t.run(async (ctx) => {
      return await ctx.db.get(docId);
    });
    expect(artifact).not.toBeNull();
    expect(artifact!.deletedAt).toBe(deletedTime);
  });

  it("cleans up multiple expired artifacts in one run", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);

    // Create 3 expired artifacts
    const docIds = [];
    for (let i = 0; i < 3; i++) {
      const { docId } = await seedArtifact(t, userId, {
        artifactId: `batch${i}`,
        expiresAt: Date.now() - (i + 1) * 60 * 60 * 1000,
      });
      docIds.push(docId);
    }

    // Run the cleanup mutation
    await t.mutation(internal.crons.cleanupExpiredArtifacts, {});

    // Verify all 3 are now marked as deleted
    for (const docId of docIds) {
      const artifact = await t.run(async (ctx) => {
        return await ctx.db.get(docId);
      });
      expect(artifact!.deletedAt).toBeDefined();
    }
  });
});

describe("Artifact Expiry — expired artifacts excluded from active count", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("expired artifact is excluded from active count, allowing new creation", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t, { plan: "free" });

    // Create 3 artifacts, one of which has expired
    await seedArtifact(t, userId, {
      artifactId: "a1",
      expiresAt: Date.now() - 60 * 60 * 1000, // expired 1 hour ago
    });
    await seedArtifact(t, userId, {
      artifactId: "a2",
      expiresAt: Date.now() + 24 * 60 * 60 * 1000, // active
    });
    await seedArtifact(t, userId, {
      artifactId: "a3",
      expiresAt: Date.now() + 24 * 60 * 60 * 1000, // active
    });

    // Active count should be 2, so we can create one more
    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>New artifact</h1>",
    });
    expect(response.status).toBe(201);
  });

  it("free user with 3 artifacts (1 expired) can create new one (VAL-SAFE-004)", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t, { plan: "free" });

    // Create 3 artifacts, one expired
    await seedArtifact(t, userId, {
      artifactId: "exp1",
      expiresAt: Date.now() - 1000, // expired
    });
    await seedArtifact(t, userId, {
      artifactId: "active1",
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
    });
    await seedArtifact(t, userId, {
      artifactId: "active2",
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
    });

    // Should be able to create a new artifact (2 active + 1 new = 3)
    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Fourth artifact but only 3 active</h1>",
    });
    expect(response.status).toBe(201);

    // But creating another one should fail (3 active now)
    const response2 = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Fifth - should fail</h1>",
    });
    expect(response2.status).toBe(402);
  });

  it("expired artifact redirects to /expired on public serving (VAL-SERVE-004)", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);

    const { artifactId } = await seedArtifact(t, userId, {
      artifactId: "serving_exp",
      expiresAt: Date.now() - 1000, // expired
    });

    const response = await t.fetch(`/a/${artifactId}`, { method: "GET" });
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("/expired");
  });

  it("expired artifact excluded from list (GET /v1/artifacts)", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);

    await seedArtifact(t, userId, {
      artifactId: "listed_active",
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
    });
    await seedArtifact(t, userId, {
      artifactId: "listed_expired",
      expiresAt: Date.now() - 1000,
    });

    const response = await t.fetch("/v1/artifacts", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toHaveLength(1);
    expect(body[0].id).toBe("listed_active");
  });
});

describe("Artifact Expiry — full lifecycle with fake timers", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("free artifact created with 24h TTL becomes expired after 24h, cleaned by cron", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t, { plan: "free" });

    // Create artifact
    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Will expire</h1>",
    });
    expect(response.status).toBe(201);
    const { id } = await response.json();

    // Verify artifact is active
    const serveResponse = await t.fetch(`/a/${id}`, { method: "GET" });
    expect(serveResponse.status).toBe(200);
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    // Advance time past 24h
    vi.advanceTimersByTime(FREE_TIER_TTL_MS + 1000);

    // Artifact should now redirect to /expired (serving endpoint checks expiresAt)
    const expiredResponse = await t.fetch(`/a/${id}`, { method: "GET" });
    expect(expiredResponse.status).toBe(302);
    expect(expiredResponse.headers.get("Location")).toContain("/expired");

    // Run cron cleanup
    await t.mutation(internal.crons.cleanupExpiredArtifacts, {});

    // Verify artifact is marked as deleted
    const artifact = await t.run(async (ctx) => {
      return await ctx.db
        .query("artifacts")
        .withIndex("by_artifactId", (q) => q.eq("artifactId", id))
        .unique();
    });
    expect(artifact!.deletedAt).toBeDefined();
  });
});
