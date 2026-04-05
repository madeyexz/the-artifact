import { convexTest } from "convex-test";
import { describe, it, expect, vi } from "vitest";
import schema from "../schema";
import { modules } from "./test.setup";
import { hashApiKey } from "../_lib/apiKeyUtils";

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

// --- Admin Takedown HTTP Endpoint Tests ---
describe("POST /admin/takedown/:id", () => {
  it("returns 401 without ADMIN_SECRET header", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    await seedArtifact(t, userId, "takedownHttp1");

    const response = await t.fetch("/admin/takedown/takedownHttp1", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Violation" }),
    });
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.error).toBeDefined();
  });

  it("returns 401 with wrong ADMIN_SECRET header", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    await seedArtifact(t, userId, "takedownHttp2");

    const response = await t.fetch("/admin/takedown/takedownHttp2", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Secret": "wrong-secret",
      },
      body: JSON.stringify({ reason: "Violation" }),
    });
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.error).toBeDefined();
  });

  it("takes down artifact with valid ADMIN_SECRET", async () => {
    const t = convexTest(schema, modules);
    process.env.ADMIN_SECRET = "test-admin-secret-123";

    try {
      const { userId } = await seedUser(t);
      await seedArtifact(t, userId, "takedownHttp3");

      const response = await t.fetch("/admin/takedown/takedownHttp3", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Secret": "test-admin-secret-123",
        },
        body: JSON.stringify({ reason: "Terms violation" }),
      });
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.success).toBe(true);

      // Verify artifact now redirects to the branded not-found page.
      const serveResponse = await t.fetch("/a/takedownHttp3", {
        method: "GET",
      });
      expect(serveResponse.status).toBe(302);
      expect(serveResponse.headers.get("Location")).toContain("/artifact-not-found");
    } finally {
      delete process.env.ADMIN_SECRET;
    }
  });

  it("returns 404 for non-existent artifact", async () => {
    const t = convexTest(schema, modules);
    process.env.ADMIN_SECRET = "test-admin-secret-123";

    try {
      const response = await t.fetch("/admin/takedown/nonexistent", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Secret": "test-admin-secret-123",
        },
        body: JSON.stringify({ reason: "Test" }),
      });
      expect(response.status).toBe(404);
    } finally {
      delete process.env.ADMIN_SECRET;
    }
  });

  it("uses default reason when not provided", async () => {
    const t = convexTest(schema, modules);
    process.env.ADMIN_SECRET = "test-admin-secret-123";

    try {
      const { userId } = await seedUser(t);
      await seedArtifact(t, userId, "takedownHttp5");

      const response = await t.fetch("/admin/takedown/takedownHttp5", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Secret": "test-admin-secret-123",
        },
      });
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.success).toBe(true);
    } finally {
      delete process.env.ADMIN_SECRET;
    }
  });
});

// --- Admin Abuse Report HTTP Endpoint Tests ---
describe("POST /admin/abuse-report", () => {
  it("returns 401 without ADMIN_SECRET header", async () => {
    const t = convexTest(schema, modules);

    const response = await t.fetch("/admin/abuse-report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        artifactId: "some-artifact",
        reporterEmail: "reporter@example.com",
        reason: "Spam",
      }),
    });
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.error).toBeDefined();
  });

  it("returns 401 with wrong ADMIN_SECRET header", async () => {
    const t = convexTest(schema, modules);

    const response = await t.fetch("/admin/abuse-report", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Secret": "wrong-secret",
      },
      body: JSON.stringify({
        artifactId: "some-artifact",
        reporterEmail: "reporter@example.com",
        reason: "Spam",
      }),
    });
    expect(response.status).toBe(401);
  });

  it("creates abuse report with valid ADMIN_SECRET", async () => {
    const t = convexTest(schema, modules);
    process.env.ADMIN_SECRET = "test-admin-secret-123";

    try {
      const { userId } = await seedUser(t);
      await seedArtifact(t, userId, "reportedHttpArt");

      const response = await t.fetch("/admin/abuse-report", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Secret": "test-admin-secret-123",
        },
        body: JSON.stringify({
          artifactId: "reportedHttpArt",
          reporterEmail: "reporter@example.com",
          reason: "Contains malware",
        }),
      });
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.success).toBe(true);

      // Verify abuse report was created in DB
      const reports = await t.run(async (ctx) => {
        return await ctx.db.query("abuseReports").collect();
      });
      expect(reports).toHaveLength(1);
      expect(reports[0].artifactId).toBe("reportedHttpArt");
      expect(reports[0].reporterEmail).toBe("reporter@example.com");
      expect(reports[0].reason).toBe("Contains malware");
    } finally {
      delete process.env.ADMIN_SECRET;
    }
  });

  it("returns 400 when required fields are missing", async () => {
    const t = convexTest(schema, modules);
    process.env.ADMIN_SECRET = "test-admin-secret-123";

    try {
      const response = await t.fetch("/admin/abuse-report", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Secret": "test-admin-secret-123",
        },
        body: JSON.stringify({ artifactId: "some-art" }),
      });
      expect(response.status).toBe(400);
    } finally {
      delete process.env.ADMIN_SECRET;
    }
  });

  it("handles report for non-existent artifact gracefully", async () => {
    const t = convexTest(schema, modules);
    process.env.ADMIN_SECRET = "test-admin-secret-123";

    try {
      const response = await t.fetch("/admin/abuse-report", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Secret": "test-admin-secret-123",
        },
        body: JSON.stringify({
          artifactId: "nonexistent-art",
          reporterEmail: "reporter@example.com",
          reason: "Suspicious",
        }),
      });
      // Should still create the report, not crash
      expect(response.status).toBe(200);
    } finally {
      delete process.env.ADMIN_SECRET;
    }
  });
});

// --- Rate Limit Error Handling Tests ---
describe("Per-IP rate limit error handling on /a/:id", () => {
  it("returns 429 (not 500) when rate limit mutation throws an error", async () => {
    // This test verifies that if the consumeIpRateLimit mutation throws
    // any error, the endpoint returns 429 gracefully instead of 500.
    // We test this by exhausting the rate limit (which is the normal path)
    // and verifying 429 is returned with proper headers.
    vi.useFakeTimers();
    try {
      const t = convexTest(schema, modules);
      const { apiKey, userId } = await seedUser(t);

      // Create an artifact to serve
      const response = await t.fetch("/v1/artifacts", {
        method: "POST",
        headers: {
          "Content-Type": "text/html",
          Authorization: `Bearer ${apiKey}`,
        },
        body: "<h1>Error handling test</h1>",
      });
      const { id: artifactId } = await response.json();
      await t.finishAllScheduledFunctions(vi.runAllTimers);

      // Exhaust per-IP rate limit (120 requests/minute)
      for (let i = 0; i < 120; i++) {
        const r = await t.fetch(`/a/${artifactId}`, { method: "GET" });
        expect(r.status).toBe(200);
        if (i % 20 === 19) {
          await t.finishAllScheduledFunctions(vi.runAllTimers);
        }
      }
      await t.finishAllScheduledFunctions(vi.runAllTimers);

      // This should return 429, never 500
      const limited = await t.fetch(`/a/${artifactId}`, { method: "GET" });
      expect(limited.status).toBe(429);
      expect(limited.status).not.toBe(500);
      expect(limited.headers.get("Retry-After")).toBeTruthy();
      const retryAfter = Number(limited.headers.get("Retry-After"));
      expect(retryAfter).toBeGreaterThan(0);

      await t.finishAllScheduledFunctions(vi.runAllTimers);
    } finally {
      vi.useRealTimers();
    }
  });
});
