import { convexTest } from "convex-test";
import { describe, it, expect, vi } from "vitest";
import schema from "./schema";
import { modules } from "./test.setup";
import { hashApiKey } from "./auth";
import { FREE_TIER_ARTIFACT_LIMIT } from "./artifacts";

/**
 * Helper: create a verified user with an API key in the test DB.
 */
async function seedUser(
  t: ReturnType<typeof convexTest>,
  opts?: { plan?: "free" | "pro"; email?: string },
) {
  const plan = opts?.plan ?? "free";
  const email = opts?.email ?? "test@example.com";
  const apiKey = `msa_${"a".repeat(64)}`;
  const apiKeyHash = await hashApiKey(apiKey);

  const userId = await t.run(async (ctx) => {
    return await ctx.db.insert("users", {
      email,
      emailVerifiedAt: Date.now(),
      apiKeyHash,
      plan,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  });

  return { userId, apiKey, apiKeyHash };
}

/**
 * Helper: create a second user with a distinct API key.
 */
async function seedUser2(
  t: ReturnType<typeof convexTest>,
  opts?: { plan?: "free" | "pro" },
) {
  const plan = opts?.plan ?? "free";
  const apiKey = `msa_${"b".repeat(64)}`;
  const apiKeyHash = await hashApiKey(apiKey);

  const userId = await t.run(async (ctx) => {
    return await ctx.db.insert("users", {
      email: "user2@example.com",
      emailVerifiedAt: Date.now(),
      apiKeyHash,
      plan,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  });

  return { userId, apiKey, apiKeyHash };
}

describe("Per-API-key rate limiting on /v1/* endpoints", () => {
  it("returns 429 with Retry-After header when per-key rate limit exceeded (free tier)", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t, { plan: "free" });

    // Free tier: 60 requests/minute. Send 60 to exhaust the bucket.
    for (let i = 0; i < 60; i++) {
      const r = await t.fetch("/v1/artifacts", {
        method: "GET",
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      expect(r.status).toBe(200);
    }

    // 61st request should be rate limited
    const limited = await t.fetch("/v1/artifacts", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(limited.status).toBe(429);
    const body = await limited.json();
    expect(body.error).toContain("Rate limit exceeded");
    expect(limited.headers.get("Retry-After")).toBeTruthy();
    // Retry-After should be a positive number (seconds)
    const retryAfter = Number(limited.headers.get("Retry-After"));
    expect(retryAfter).toBeGreaterThan(0);
  });

  it("rate limit resets after cooldown period", async () => {
    vi.useFakeTimers();
    try {
      const t = convexTest(schema, modules);
      const { apiKey } = await seedUser(t, { plan: "free" });

      // Exhaust the rate limit
      for (let i = 0; i < 60; i++) {
        await t.fetch("/v1/artifacts", {
          method: "GET",
          headers: { Authorization: `Bearer ${apiKey}` },
        });
      }

      // Verify we're rate limited
      const limited = await t.fetch("/v1/artifacts", {
        method: "GET",
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      expect(limited.status).toBe(429);
      const retryAfter = Number(limited.headers.get("Retry-After"));
      expect(retryAfter).toBeGreaterThan(0);
      expect(retryAfter).toBeLessThanOrEqual(60);

      // Advance time past the cooldown period (token bucket refills over 1 minute)
      vi.advanceTimersByTime(61 * 1000);

      // After cooldown, the rate limit should be reset — request should succeed
      const afterCooldown = await t.fetch("/v1/artifacts", {
        method: "GET",
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      expect(afterCooldown.status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });

  it("Pro user has higher rate limit than free user", async () => {
    const t = convexTest(schema, modules);
    const { apiKey: freeKey } = await seedUser(t, { plan: "free" });
    const { apiKey: proKey } = await seedUser2(t, { plan: "pro" });

    // Send 60 requests for free user (should exhaust free tier)
    for (let i = 0; i < 60; i++) {
      await t.fetch("/v1/artifacts", {
        method: "GET",
        headers: { Authorization: `Bearer ${freeKey}` },
      });
    }

    // Free user should now be rate limited
    const freeLimited = await t.fetch("/v1/artifacts", {
      method: "GET",
      headers: { Authorization: `Bearer ${freeKey}` },
    });
    expect(freeLimited.status).toBe(429);

    // Pro user at 60 requests should still have capacity
    for (let i = 0; i < 60; i++) {
      await t.fetch("/v1/artifacts", {
        method: "GET",
        headers: { Authorization: `Bearer ${proKey}` },
      });
    }

    // Pro user should NOT be rate limited at 61 requests (has 120 req/min)
    const proNotLimited = await t.fetch("/v1/artifacts", {
      method: "GET",
      headers: { Authorization: `Bearer ${proKey}` },
    });
    expect(proNotLimited.status).toBe(200);
  });

  it("rate limit applies to all /v1/* endpoints (POST, PUT, DELETE, GET)", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t, { plan: "free" });

    // Exhaust rate limit using GET /v1/artifacts
    for (let i = 0; i < 60; i++) {
      await t.fetch("/v1/artifacts", {
        method: "GET",
        headers: { Authorization: `Bearer ${apiKey}` },
      });
    }

    // All /v1/* endpoints should now return 429
    const postResp = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>test</h1>",
    });
    expect(postResp.status).toBe(429);

    const putResp = await t.fetch("/v1/artifacts/abc123", {
      method: "PUT",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>test</h1>",
    });
    expect(putResp.status).toBe(429);

    const deleteResp = await t.fetch("/v1/artifacts/abc123", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(deleteResp.status).toBe(429);
  });

  it("429 response body has consistent JSON { error } format", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t, { plan: "free" });

    // Exhaust rate limit
    for (let i = 0; i < 60; i++) {
      await t.fetch("/v1/artifacts", {
        method: "GET",
        headers: { Authorization: `Bearer ${apiKey}` },
      });
    }

    const limited = await t.fetch("/v1/artifacts", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(limited.status).toBe(429);
    const body = await limited.json();
    expect(body).toHaveProperty("error");
    expect(typeof body.error).toBe("string");
  });
});

describe("Per-IP rate limiting on /a/:id serving endpoint", () => {
  it("returns 429 when per-IP rate limit exceeded on artifact serving", async () => {
    vi.useFakeTimers();
    try {
      const t = convexTest(schema, modules);
      const { apiKey } = await seedUser(t);

      // Create an artifact to serve
      const response = await t.fetch("/v1/artifacts", {
        method: "POST",
        headers: {
          "Content-Type": "text/html",
          Authorization: `Bearer ${apiKey}`,
        },
        body: "<h1>Rate limit test</h1>",
      });
      const { id: artifactId } = await response.json();

      // Drain any scheduled functions from artifact creation
      await t.finishAllScheduledFunctions(vi.runAllTimers);

      // Exhaust per-IP rate limit (120 requests/minute)
      for (let i = 0; i < 120; i++) {
        const r = await t.fetch(`/a/${artifactId}`, { method: "GET" });
        expect(r.status).toBe(200);
        // Drain scheduled view tracking functions periodically
        if (i % 20 === 19) {
          await t.finishAllScheduledFunctions(vi.runAllTimers);
        }
      }
      await t.finishAllScheduledFunctions(vi.runAllTimers);

      // 121st request should be rate limited
      const limited = await t.fetch(`/a/${artifactId}`, { method: "GET" });
      expect(limited.status).toBe(429);
      expect(limited.headers.get("Retry-After")).toBeTruthy();
      const retryAfter = Number(limited.headers.get("Retry-After"));
      expect(retryAfter).toBeGreaterThan(0);

      await t.finishAllScheduledFunctions(vi.runAllTimers);
    } finally {
      vi.useRealTimers();
    }
  });

  it("per-IP rate limit returns JSON error body with Retry-After", async () => {
    vi.useFakeTimers();
    try {
      const t = convexTest(schema, modules);
      const { apiKey } = await seedUser(t);

      // Create an artifact
      const response = await t.fetch("/v1/artifacts", {
        method: "POST",
        headers: {
          "Content-Type": "text/html",
          Authorization: `Bearer ${apiKey}`,
        },
        body: "<h1>test</h1>",
      });
      const { id: artifactId } = await response.json();

      // Drain scheduled functions from creation
      await t.finishAllScheduledFunctions(vi.runAllTimers);

      // Exhaust per-IP rate limit
      for (let i = 0; i < 120; i++) {
        await t.fetch(`/a/${artifactId}`, { method: "GET" });
        if (i % 20 === 19) {
          await t.finishAllScheduledFunctions(vi.runAllTimers);
        }
      }
      await t.finishAllScheduledFunctions(vi.runAllTimers);

      const limited = await t.fetch(`/a/${artifactId}`, { method: "GET" });
      expect(limited.status).toBe(429);
      const body = await limited.text();
      expect(body).toContain("Rate limit exceeded");

      await t.finishAllScheduledFunctions(vi.runAllTimers);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Concurrent quota enforcement", () => {
  it("sequential creates from free user at 2/3 quota: first succeeds, second blocked (transactional)", async () => {
    vi.useFakeTimers();
    try {
      const t = convexTest(schema, modules);
      const { apiKey, userId } = await seedUser(t, { plan: "free" });

      // Seed 2 existing artifacts (2 of 3 quota)
      for (let i = 0; i < 2; i++) {
        const storageId = await t.run(async (ctx) => {
          return await ctx.storage.store(
            new Blob([`<html>artifact ${i}</html>`], { type: "text/html" }),
          );
        });
        await t.run(async (ctx) => {
          await ctx.db.insert("artifacts", {
            artifactId: `existing${i}`,
            ownerId: userId,
            storageId,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            viewCount: 0,
          });
        });
      }

      // First create should succeed (2 -> 3)
      const r1 = await t.fetch("/v1/artifacts", {
        method: "POST",
        headers: {
          "Content-Type": "text/html",
          Authorization: `Bearer ${apiKey}`,
        },
        body: "<h1>Third artifact</h1>",
      });
      expect(r1.status).toBe(201);

      // Second create should fail (at 3/3 limit)
      const r2 = await t.fetch("/v1/artifacts", {
        method: "POST",
        headers: {
          "Content-Type": "text/html",
          Authorization: `Bearer ${apiKey}`,
        },
        body: "<h1>Fourth artifact - blocked</h1>",
      });
      expect(r2.status).toBe(402);

      // Verify total active artifacts is exactly at limit
      const artifactCount = await t.run(async (ctx) => {
        const all = await ctx.db.query("artifacts").collect();
        return all.filter((a) => !a.deletedAt).length;
      });
      expect(artifactCount).toBe(FREE_TIER_ARTIFACT_LIMIT);

      await t.finishAllScheduledFunctions(vi.runAllTimers);
    } finally {
      vi.useRealTimers();
    }
  });
});
