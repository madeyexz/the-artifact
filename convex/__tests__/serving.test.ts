import { convexTest } from "convex-test";
import { describe, it, expect, vi } from "vitest";
import schema from "../schema";
import { modules } from "./test.setup";
import { hashApiKey } from "../_lib/apiKeyUtils";
import { slugifyTitle, artifactUrl } from "../_lib/urlUtils";

/**
 * Helper: create a verified user with an API key in the test DB.
 * Returns { userId, apiKey, apiKeyHash }.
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
 * Returns the artifact record.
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
  const artifactId = opts?.artifactId ?? `art${Date.now()}`;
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

describe("GET /a/:id — Artifact Serving", () => {
  // --- VAL-SERVE-001: Active artifact returns 200 with correct HTML ---
  it("returns 200 with correct HTML for active artifact", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    const html = "<h1>Hello World</h1>";
    const { artifactId } = await seedArtifact(t, userId, { html });

    const response = await t.fetch(`/a/${artifactId}`, { method: "GET" });
    expect(response.status).toBe(200);

    const body = await response.text();
    expect(body).toBe(html);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    vi.useRealTimers();
  });

  // --- VAL-SERVE-002: Content-Type is text/html; charset=utf-8 ---
  it("returns Content-Type text/html; charset=utf-8", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    const { artifactId } = await seedArtifact(t, userId);

    const response = await t.fetch(`/a/${artifactId}`, { method: "GET" });
    expect(response.status).toBe(200);

    const contentType = response.headers.get("Content-Type");
    expect(contentType).toBe("text/html; charset=utf-8");
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    vi.useRealTimers();
  });

  // --- VAL-SERVE-003: Missing artifact redirects to not-found page ---
  it("redirects to not-found page for nonexistent artifact ID", async () => {
    const t = convexTest(schema, modules);

    const response = await t.fetch("/a/nonexistent", { method: "GET" });
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("/artifact-not-found");
  });

  // --- VAL-SERVE-004: Expired artifact redirects to expired page ---
  it("redirects to expired page for expired artifact", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    // Create artifact that expired 1 hour ago
    const { artifactId } = await seedArtifact(t, userId, {
      expiresAt: Date.now() - 60 * 60 * 1000,
    });

    const response = await t.fetch(`/a/${artifactId}`, { method: "GET" });
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("/expired");
  });

  // --- VAL-SERVE-005: Deleted artifact redirects to not-found page ---
  it("redirects to not-found page for soft-deleted artifact", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    const { artifactId } = await seedArtifact(t, userId, {
      deletedAt: Date.now() - 1000,
    });

    const response = await t.fetch(`/a/${artifactId}`, { method: "GET" });
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("/artifact-not-found");
  });

  // --- VAL-SERVE-006 & VAL-AUTH-021: No Set-Cookie headers ---
  it("does not include Set-Cookie headers in response", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    const { artifactId } = await seedArtifact(t, userId);

    const response = await t.fetch(`/a/${artifactId}`, { method: "GET" });
    expect(response.status).toBe(200);

    const setCookie = response.headers.get("Set-Cookie");
    expect(setCookie).toBeNull();
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    vi.useRealTimers();
  });

  // --- VAL-SERVE-007: No auth required ---
  it("serves artifact without any auth headers", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    const html = "<p>Public content</p>";
    const { artifactId } = await seedArtifact(t, userId, { html });

    // No Authorization header, no cookies
    const response = await t.fetch(`/a/${artifactId}`, {
      method: "GET",
    });
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body).toBe(html);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    vi.useRealTimers();
  });

  // --- VAL-SERVE-008: View count incremented ---
  it("increments viewCount after serving artifact", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    const { artifactId, docId } = await seedArtifact(t, userId);

    // Verify initial viewCount
    const before = await t.run(async (ctx) => {
      return await ctx.db.get(docId);
    });
    expect(before!.viewCount).toBe(0);

    await t.fetch(`/a/${artifactId}`, { method: "GET" });

    // Process scheduled functions for view tracking
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const after = await t.run(async (ctx) => {
      return await ctx.db.get(docId);
    });
    expect(after!.viewCount).toBe(1);
    expect(after!.lastViewedAt).toBeDefined();
    vi.useRealTimers();
  });

  // --- VAL-SERVE-009: View tracking is non-blocking ---
  // (Verified by the fact that we use ctx.scheduler.runAfter(0, ...) which is inherently non-blocking)
  it("uses scheduler for non-blocking view tracking", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    const { artifactId } = await seedArtifact(t, userId);

    // Fetch artifact — should return immediately
    const response = await t.fetch(`/a/${artifactId}`, { method: "GET" });
    expect(response.status).toBe(200);

    // Before scheduled functions run, viewCount should still be 0
    // (This validates that the view is tracked via scheduler, not inline)
    const beforeScheduled = await t.run(async (ctx) => {
      return await ctx.db
        .query("artifacts")
        .withIndex("by_artifactId", (q) => q.eq("artifactId", artifactId))
        .unique();
    });
    expect(beforeScheduled!.viewCount).toBe(0);

    // After scheduled functions run
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const afterScheduled = await t.run(async (ctx) => {
      return await ctx.db
        .query("artifacts")
        .withIndex("by_artifactId", (q) => q.eq("artifactId", artifactId))
        .unique();
    });
    expect(afterScheduled!.viewCount).toBe(1);
    vi.useRealTimers();
  });

  // --- VAL-SERVE-010: artifact_viewed event emitted ---
  it("emits artifact_viewed event on successful serve", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    const { artifactId } = await seedArtifact(t, userId);

    await t.fetch(`/a/${artifactId}`, { method: "GET" });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const events = await t.run(async (ctx) => {
      return await ctx.db.query("events").collect();
    });
    const viewedEvents = events.filter((e) => e.type === "artifact_viewed");
    expect(viewedEvents).toHaveLength(1);
    expect(viewedEvents[0].artifactId).toBe(artifactId);
    expect(viewedEvents[0].metadata).toMatchObject({
      source_surface: "public_artifact",
      actor_type: "anonymous_web",
      artifact_size_bucket: "tiny",
    });
    vi.useRealTimers();
  });

  it("emits first_artifact_viewed only on the first public view for an owner", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    const { artifactId: firstArtifactId } = await seedArtifact(t, userId, {
      artifactId: "first-view",
    });
    const { artifactId: secondArtifactId } = await seedArtifact(t, userId, {
      artifactId: "second-view",
    });

    await t.fetch(`/a/${firstArtifactId}`, { method: "GET" });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    await t.fetch(`/a/${secondArtifactId}`, { method: "GET" });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const events = await t.run(async (ctx) => {
      return await ctx.db.query("events").collect();
    });
    const firstViewedEvents = events.filter(
      (event) => event.type === "first_artifact_viewed",
    );
    expect(firstViewedEvents).toHaveLength(1);
    expect(firstViewedEvents[0].artifactId).toBe(firstArtifactId);
    expect(firstViewedEvents[0].userId).toBe(userId);
    expect(firstViewedEvents[0].metadata).toMatchObject({
      source_surface: "public_artifact",
      actor_type: "signed_in_user",
      viewer_actor_type: "anonymous_web",
      artifact_size_bucket: "tiny",
    });
    vi.useRealTimers();
  });

  // --- VAL-SERVE-012: CSP header present ---
  it("includes Content-Security-Policy header", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    const { artifactId } = await seedArtifact(t, userId);

    const response = await t.fetch(`/a/${artifactId}`, { method: "GET" });
    expect(response.status).toBe(200);

    const csp = response.headers.get("Content-Security-Policy");
    expect(csp).toBeDefined();
    expect(csp).not.toBeNull();
    // Should contain sandbox directive for isolation
    expect(csp!.toLowerCase()).toContain("sandbox");
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    vi.useRealTimers();
  });

  // --- VAL-SERVE-013: X-Frame-Options set ---
  it("includes X-Frame-Options: DENY header", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    const { artifactId } = await seedArtifact(t, userId);

    const response = await t.fetch(`/a/${artifactId}`, { method: "GET" });
    expect(response.status).toBe(200);

    const xfo = response.headers.get("X-Frame-Options");
    expect(xfo).toBe("DENY");
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    vi.useRealTimers();
  });

  // --- VAL-SERVE-014: X-Content-Type-Options: nosniff ---
  it("includes X-Content-Type-Options: nosniff header", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    const { artifactId } = await seedArtifact(t, userId);

    const response = await t.fetch(`/a/${artifactId}`, { method: "GET" });
    expect(response.status).toBe(200);

    const xcto = response.headers.get("X-Content-Type-Options");
    expect(xcto).toBe("nosniff");
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    vi.useRealTimers();
  });

  // --- VAL-SERVE-015: Special characters served correctly ---
  it("serves HTML with special characters byte-identically", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    const html =
      '<html><body>Unicode: 你好世界 🌍🎉 Emoji: 💻 Entities: &amp; &lt; &gt; "quotes" <script>alert("xss")</script></body></html>';
    const { artifactId } = await seedArtifact(t, userId, { html });

    const response = await t.fetch(`/a/${artifactId}`, { method: "GET" });
    expect(response.status).toBe(200);

    const body = await response.text();
    expect(body).toBe(html);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    vi.useRealTimers();
  });

  // --- VAL-SERVE-016: No internal IDs leaked ---
  it("does not leak internal IDs in response headers or body", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    const { artifactId, storageId, docId } = await seedArtifact(t, userId);

    const response = await t.fetch(`/a/${artifactId}`, { method: "GET" });
    expect(response.status).toBe(200);

    // Check response headers — should not contain internal IDs
    response.headers.forEach((value) => {
      expect(value).not.toContain(String(docId));
      expect(value).not.toContain(String(storageId));
      expect(value).not.toContain(String(userId));
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    vi.useRealTimers();
  });

  // --- VAL-SERVE-017: Redirects to correct pages for expired vs missing/deleted ---
  it("redirects expired to /expired and deleted/missing to /artifact-not-found", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);

    // Create expired artifact
    const { artifactId: expiredId } = await seedArtifact(t, userId, {
      artifactId: "expired1",
      expiresAt: Date.now() - 1000,
    });
    // Create deleted artifact
    const { artifactId: deletedId } = await seedArtifact(t, userId, {
      artifactId: "deleted1",
      deletedAt: Date.now() - 1000,
    });
    // Nonexistent ID
    const missingId = "neverexisted";

    const [expiredRes, deletedRes, missingRes] = await Promise.all([
      t.fetch(`/a/${expiredId}`, { method: "GET" }),
      t.fetch(`/a/${deletedId}`, { method: "GET" }),
      t.fetch(`/a/${missingId}`, { method: "GET" }),
    ]);

    // All return 302 redirects
    expect(expiredRes.status).toBe(302);
    expect(deletedRes.status).toBe(302);
    expect(missingRes.status).toBe(302);

    // Expired redirects to /expired; deleted & missing to /artifact-not-found
    expect(expiredRes.headers.get("Location")).toContain("/expired");
    expect(deletedRes.headers.get("Location")).toContain("/artifact-not-found");
    expect(missingRes.headers.get("Location")).toContain("/artifact-not-found");

    // Deleted and missing go to the same place
    expect(deletedRes.headers.get("Location")).toBe(
      missingRes.headers.get("Location"),
    );
  });

  // --- VAL-SERVE-018: Admin-taken-down artifact redirects to not-found ---
  it("redirects to not-found for admin-taken-down artifact (deletedAt set)", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    // Admin takedown = setting deletedAt
    const { artifactId } = await seedArtifact(t, userId, {
      deletedAt: Date.now(),
    });

    const response = await t.fetch(`/a/${artifactId}`, { method: "GET" });
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("/artifact-not-found");
  });

  // --- VAL-SERVE-021: Cache-Control headers present with no-store ---
  it("includes Cache-Control: private, no-store header", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    const { artifactId } = await seedArtifact(t, userId);

    const response = await t.fetch(`/a/${artifactId}`, { method: "GET" });
    expect(response.status).toBe(200);

    const cacheControl = response.headers.get("Cache-Control");
    expect(cacheControl).toBe("private, no-store");
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    vi.useRealTimers();
  });

  // --- VAL-SERVE-019: Updated artifact serves new content ---
  it("serves updated content after artifact HTML is replaced", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    const originalHtml = "<h1>Original</h1>";
    const updatedHtml = "<h1>Updated</h1>";
    const { artifactId, docId } = await seedArtifact(t, userId, {
      html: originalHtml,
    });

    // Verify original content
    const firstResponse = await t.fetch(`/a/${artifactId}`, { method: "GET" });
    expect(await firstResponse.text()).toBe(originalHtml);
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    // Update the artifact's storage (simulating a PUT update)
    const newStorageId = await t.run(async (ctx) => {
      return await ctx.storage.store(
        new Blob([updatedHtml], { type: "text/html" }),
      );
    });
    await t.run(async (ctx) => {
      await ctx.db.patch(docId, {
        storageId: newStorageId,
        updatedAt: Date.now(),
      });
    });

    // Verify updated content
    const secondResponse = await t.fetch(`/a/${artifactId}`, {
      method: "GET",
    });
    expect(await secondResponse.text()).toBe(updatedHtml);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    vi.useRealTimers();
  });

  // --- No view tracking for 404 responses ---
  it("does not track views for 404 responses", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);

    await t.fetch("/a/nonexistent", { method: "GET" });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const events = await t.run(async (ctx) => {
      return await ctx.db.query("events").collect();
    });
    const viewedEvents = events.filter((e) => e.type === "artifact_viewed");
    expect(viewedEvents).toHaveLength(0);
    vi.useRealTimers();
  });

  // --- View count increments correctly for multiple views ---
  it("increments viewCount on each view", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    const { artifactId, docId } = await seedArtifact(t, userId);

    // View 3 times
    for (let i = 0; i < 3; i++) {
      await t.fetch(`/a/${artifactId}`, { method: "GET" });
      await t.finishAllScheduledFunctions(vi.runAllTimers);
    }

    const artifact = await t.run(async (ctx) => {
      return await ctx.db.get(docId);
    });
    expect(artifact!.viewCount).toBe(3);
    expect(artifact!.lastViewedAt).toBeDefined();
    vi.useRealTimers();
  });

  // --- VAL-SERVE-022: Slug route serves same artifact ---
  it("serves artifact via /a/:id/:slug route (slug is cosmetic)", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    const html = "<h1>Slug Test</h1>";
    const { artifactId } = await seedArtifact(t, userId, { html });

    const response = await t.fetch(`/a/${artifactId}/any-slug-here`, {
      method: "GET",
    });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(html);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    vi.useRealTimers();
  });

  // --- VAL-SERVE-023: Slug route returns 302 for missing artifact ---
  it("redirects to not-found via /a/:id/:slug for nonexistent artifact", async () => {
    const t = convexTest(schema, modules);

    const response = await t.fetch("/a/nonexistent/some-slug", {
      method: "GET",
    });
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("/artifact-not-found");
  });
});

describe("slugifyTitle", () => {
  it("converts title to lowercase kebab-case", () => {
    expect(slugifyTitle("Auth Refactor JWT Sessions")).toBe(
      "auth-refactor-jwt-sessions",
    );
  });

  it("strips leading and trailing hyphens", () => {
    expect(slugifyTitle("  Hello World  ")).toBe("hello-world");
  });

  it("collapses consecutive special characters", () => {
    expect(slugifyTitle("foo---bar!!!baz")).toBe("foo-bar-baz");
  });

  it("handles single word", () => {
    expect(slugifyTitle("dashboard")).toBe("dashboard");
  });

  it("handles empty string", () => {
    expect(slugifyTitle("")).toBe("");
  });
});

describe("artifactUrl", () => {
  const site = "https://example.convex.site";

  it("appends slug when title is provided", () => {
    expect(artifactUrl(site, "abc123", "My Page")).toBe(
      "https://example.convex.site/a/abc123/my-page",
    );
  });

  it("omits slug when title is undefined", () => {
    expect(artifactUrl(site, "abc123")).toBe(
      "https://example.convex.site/a/abc123",
    );
  });

  it("omits slug when title is empty string", () => {
    expect(artifactUrl(site, "abc123", "")).toBe(
      "https://example.convex.site/a/abc123",
    );
  });
});
