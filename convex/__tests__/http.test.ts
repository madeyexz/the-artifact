import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import schema from "../schema";
import { modules } from "./test.setup";
import { hashApiKey } from "../_lib/apiKeyUtils";
import { FREE_TIER_ARTIFACT_LIMIT, MAX_PAYLOAD_SIZE } from "../artifacts";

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
 * Helper: create N active artifacts for a user.
 */
async function seedArtifacts(
  t: ReturnType<typeof convexTest>,
  userId: any,
  count: number,
) {
  for (let i = 0; i < count; i++) {
    const storageId = await t.run(async (ctx) => {
      return await ctx.storage.store(
        new Blob([`<html>artifact ${i}</html>`], { type: "text/html" }),
      );
    });
    await t.run(async (ctx) => {
      await ctx.db.insert("artifacts", {
        artifactId: `art${i}${Date.now()}`,
        ownerId: userId,
        storageId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        viewCount: 0,
      });
    });
  }
}

describe("GET /v1/apps/catalog/*", () => {
  it("returns an app prompt describing Next app structure and built-in actions", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/apps/catalog/prompt", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    expect(response.status).toBe(200);
    const prompt = await response.text();
    expect(prompt).toContain("Next.js");
    expect(prompt).toContain("Slot");
    expect(prompt).toContain("navigate");
    expect(prompt).toContain("/routes");
    expect(prompt).toContain("theme");
    expect(prompt).toContain("radius");
  });

  it("returns an app JSON schema with routes in strict mode", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/apps/catalog/schema?strict=true", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.type).toBe("object");
    expect(body.additionalProperties).toBe(false);
    expect(body.properties.routes).toBeDefined();
    expect(body.properties.theme).toBeDefined();
    expect(body.properties.theme.properties.colors).toBeDefined();
  });

  it("returns app components including Slot for layouts", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/apps/catalog/components", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.count).toBeGreaterThan(30);
    expect(body.components).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "Card" }),
        expect.objectContaining({ type: "Heading" }),
        expect.objectContaining({ type: "Slot", isBuiltIn: true }),
      ]),
    );
  });
});

describe("POST /v1/artifacts", () => {
  // --- Auth Tests ---

  it("returns 401 without Authorization header", async () => {
    const t = convexTest(schema, modules);
    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: { "Content-Type": "text/html" },
      body: "<h1>Hello</h1>",
    });
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body).toEqual({ error: "Unauthorized" });
  });

  it("returns 401 with invalid API key", async () => {
    const t = convexTest(schema, modules);
    // Seed a user so there's a valid key in the DB
    await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: "Bearer artifact_invalidkey",
      },
      body: "<h1>Hello</h1>",
    });
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body).toEqual({ error: "Unauthorized" });
  });

  it("returns 401 with malformed Authorization header (Basic scheme)", async () => {
    const t = convexTest(schema, modules);
    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: "Basic dXNlcjpwYXNz",
      },
      body: "<h1>Hello</h1>",
    });
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body).toEqual({ error: "Unauthorized" });
  });

  it("returns 401 with empty Bearer token", async () => {
    const t = convexTest(schema, modules);
    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: "Bearer ",
      },
      body: "<h1>Hello</h1>",
    });
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body).toEqual({ error: "Unauthorized" });
  });

  // --- Content-Type Tests ---

  it("returns 415 with wrong Content-Type (text/plain)", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/plain",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "hello",
    });
    expect(response.status).toBe(415);
    const body = await response.json();
    expect(body).toEqual({
      error: "Content-Type must be text/html or application/json",
    });
  });

  it("returns 415 with missing Content-Type", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Hello</h1>",
    });
    expect(response.status).toBe(415);
    const body = await response.json();
    expect(body).toEqual({
      error: "Content-Type must be text/html or application/json",
    });
  });

  it("accepts Content-Type text/html without charset", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Hello</h1>",
    });
    expect(response.status).toBe(201);
  });

  it("accepts Content-Type text/html; charset=utf-8", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Hello</h1>",
    });
    expect(response.status).toBe(201);
  });

  // --- Body Validation Tests ---

  it("returns 400 with empty body", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "",
    });
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body).toEqual({ error: "Request body must not be empty" });
  });

  it("returns 413 with oversized payload", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    // Create a string larger than MAX_PAYLOAD_SIZE
    const oversizedBody = "x".repeat(MAX_PAYLOAD_SIZE + 1);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: oversizedBody,
    });
    expect(response.status).toBe(413);
    const body = await response.json();
    expect(body.error).toContain("Payload too large");
  });

  it("accepts payload at exactly the size limit", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    // Exactly at the limit
    const atLimitBody = "x".repeat(MAX_PAYLOAD_SIZE);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: atLimitBody,
    });
    expect(response.status).toBe(201);
  });

  // --- Quota Tests (transactional — quota check inside mutation) ---

  it("returns 402 when free user exceeds artifact quota", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t, { plan: "free" });

    // Seed 3 active artifacts (free tier limit)
    await seedArtifacts(t, userId, FREE_TIER_ARTIFACT_LIMIT);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Fourth artifact</h1>",
    });
    expect(response.status).toBe(402);
    const body = await response.json();
    expect(body.error).toContain("Free tier limit reached");
  });

  it("emits paywall_hit event when quota exceeded", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t, { plan: "free" });

    await seedArtifacts(t, userId, FREE_TIER_ARTIFACT_LIMIT);

    await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Blocked</h1>",
    });

    const events = await t.run(async (ctx) => {
      return await ctx.db.query("events").collect();
    });
    const paywallEvents = events.filter((e) => e.type === "paywall_hit");
    expect(paywallEvents).toHaveLength(1);
    expect(paywallEvents[0].userId).toEqual(userId);
  });

  it("cleans up stored blob when quota is exceeded (no orphaned blobs)", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t, { plan: "free" });

    // Seed 3 active artifacts (free tier limit)
    await seedArtifacts(t, userId, FREE_TIER_ARTIFACT_LIMIT);

    // Count storage files before
    const storageBefore = await t.run(async (ctx) => {
      return await ctx.db.system.query("_storage").collect();
    });

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Should be cleaned up</h1>",
    });
    expect(response.status).toBe(402);

    // Verify no new storage files remain (blob was cleaned up)
    const storageAfter = await t.run(async (ctx) => {
      return await ctx.db.system.query("_storage").collect();
    });
    expect(storageAfter.length).toBe(storageBefore.length);
  });

  it("does not create artifact record when quota is exceeded", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t, { plan: "free" });

    await seedArtifacts(t, userId, FREE_TIER_ARTIFACT_LIMIT);

    // Count artifacts before
    const artifactsBefore = await t.run(async (ctx) => {
      return await ctx.db.query("artifacts").collect();
    });

    await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Should not exist</h1>",
    });

    // Verify no new artifact was created
    const artifactsAfter = await t.run(async (ctx) => {
      return await ctx.db.query("artifacts").collect();
    });
    expect(artifactsAfter.length).toBe(artifactsBefore.length);
  });

  it("quota check is transactional (inside the mutation, not a separate query)", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t, { plan: "free" });

    // Seed exactly at limit - 1 (2 artifacts)
    await seedArtifacts(t, userId, FREE_TIER_ARTIFACT_LIMIT - 1);

    // Create one more — should succeed (now at limit)
    const response1 = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Third artifact</h1>",
    });
    expect(response1.status).toBe(201);

    // Next one should fail (at limit)
    const response2 = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Fourth artifact - blocked</h1>",
    });
    expect(response2.status).toBe(402);
  });

  it("allows pro user to bypass free quota limit", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t, { plan: "pro" });

    // Seed more than free limit
    await seedArtifacts(t, userId, FREE_TIER_ARTIFACT_LIMIT);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Pro artifact</h1>",
    });
    expect(response.status).toBe(201);
  });

  // --- Happy Path Tests ---

  it("creates artifact and returns { id, url }", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Hello World</h1>",
    });
    expect(response.status).toBe(201);

    const body = await response.json();
    expect(body.id).toBeDefined();
    expect(typeof body.id).toBe("string");
    expect(body.id.length).toBeGreaterThanOrEqual(6);
    expect(body.id.length).toBeLessThanOrEqual(8);
    expect(body.url).toBeDefined();
    expect(body.url).toContain(`/a/${body.id}`);
  });

  it("returns artifact ID that is alphanumeric", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Test</h1>",
    });
    const body = await response.json();
    expect(body.id).toMatch(/^[a-zA-Z0-9]+$/);
  });

  it("stores HTML byte-identically in storage", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const html = "<h1>Hello 🌍 World</h1><p>Special chars: &amp; < > \"</p>";

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: html,
    });
    expect(response.status).toBe(201);
    const { id } = await response.json();

    // Fetch the artifact record and verify storage
    const artifact = await t.run(async (ctx) => {
      return await ctx.db
        .query("artifacts")
        .withIndex("by_artifactId", (q) => q.eq("artifactId", id))
        .unique();
    });
    expect(artifact).not.toBeNull();

    const storedText = await t.run(async (ctx) => {
      const blob = await ctx.storage.get(artifact!.storageId);
      if (!blob) return null;
      return await blob.text();
    });
    expect(storedText).not.toBeNull();
    expect(storedText).toBe(html);
  });

  it("emits artifact_created event on successful creation", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);
    const html = "<h1>Event test</h1>";

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: html,
    });
    const { id } = await response.json();

    const events = await t.run(async (ctx) => {
      return await ctx.db.query("events").collect();
    });
    const createdEvents = events.filter(
      (e) => e.type === "artifact_created",
    );
    expect(createdEvents).toHaveLength(1);
    expect(createdEvents[0].userId).toEqual(userId);
    expect(createdEvents[0].artifactId).toBe(id);
    expect(createdEvents[0].metadata).toMatchObject({
      source_surface: "api",
      actor_type: "api_key_actor",
      artifact_size_bucket: "tiny",
      request_bytes: html.length,
    });
  });

  it("emits first_artifact_created only for the owner's first artifact", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>First</h1>",
    });

    await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Second</h1>",
    });

    const events = await t.run(async (ctx) => {
      return await ctx.db.query("events").collect();
    });
    const firstCreatedEvents = events.filter(
      (event) => event.type === "first_artifact_created",
    );
    expect(firstCreatedEvents).toHaveLength(1);
  });

  it("sets expiresAt for free user artifacts (24h TTL)", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t, { plan: "free" });

    const before = Date.now();
    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Expiring</h1>",
    });
    const after = Date.now();
    const { id } = await response.json();

    const artifact = await t.run(async (ctx) => {
      return await ctx.db
        .query("artifacts")
        .withIndex("by_artifactId", (q) => q.eq("artifactId", id))
        .unique();
    });
    expect(artifact!.expiresAt).toBeDefined();

    // expiresAt should be ~24h from now
    const twentyFourHours = 24 * 60 * 60 * 1000;
    expect(artifact!.expiresAt!).toBeGreaterThanOrEqual(
      before + twentyFourHours,
    );
    expect(artifact!.expiresAt!).toBeLessThanOrEqual(
      after + twentyFourHours + 1000,
    );
  });

  it("does not set expiresAt for pro user artifacts", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t, { plan: "pro" });

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Pro artifact</h1>",
    });
    const { id } = await response.json();

    const artifact = await t.run(async (ctx) => {
      return await ctx.db
        .query("artifacts")
        .withIndex("by_artifactId", (q) => q.eq("artifactId", id))
        .unique();
    });
    expect(artifact!.expiresAt).toBeUndefined();
  });

  it("creates artifact record with correct fields", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Fields test</h1>",
    });
    const { id } = await response.json();

    const artifact = await t.run(async (ctx) => {
      return await ctx.db
        .query("artifacts")
        .withIndex("by_artifactId", (q) => q.eq("artifactId", id))
        .unique();
    });
    expect(artifact).not.toBeNull();
    expect(artifact!.artifactId).toBe(id);
    expect(artifact!.ownerId).toEqual(userId);
    expect(artifact!.storageId).toBeDefined();
    expect(artifact!.createdAt).toBeDefined();
    expect(artifact!.updatedAt).toBeDefined();
    expect(artifact!.viewCount).toBe(0);
    expect(artifact!.deletedAt).toBeUndefined();
  });

  // --- Response Format Tests ---

  it("returns JSON response with correct Content-Type", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Hello</h1>",
    });
    expect(response.headers.get("Content-Type")).toContain("application/json");
  });

  it("does not echo API key in response body or headers", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Hello</h1>",
    });

    // Check response body
    const responseText = await response.clone().text();
    expect(responseText).not.toContain(apiKey);
    expect(responseText).not.toContain("artifact_");

    // Check response headers
    response.headers.forEach((value) => {
      expect(value).not.toContain(apiKey);
    });
  });

  // --- Error format consistency ---

  it("all error responses have consistent JSON { error: string } format", async () => {
    const t = convexTest(schema, modules);
    const { apiKey, userId } = await seedUser(t);

    // 401 - no auth
    const r401 = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: { "Content-Type": "text/html" },
      body: "<h1>No auth</h1>",
    });
    const b401 = await r401.json();
    expect(b401).toHaveProperty("error");
    expect(typeof b401.error).toBe("string");

    // 415 - wrong content type
    const r415 = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "{}",
    });
    const b415 = await r415.json();
    expect(b415).toHaveProperty("error");
    expect(typeof b415.error).toBe("string");

    // 400 - empty body
    const r400 = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "",
    });
    const b400 = await r400.json();
    expect(b400).toHaveProperty("error");
    expect(typeof b400.error).toBe("string");

    // 402 - quota exceeded
    await seedArtifacts(t, userId, FREE_TIER_ARTIFACT_LIMIT);
    const r402 = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Blocked</h1>",
    });
    const b402 = await r402.json();
    expect(b402).toHaveProperty("error");
    expect(typeof b402.error).toBe("string");
  });
});

describe("generateArtifactId", () => {
  it("generates 8-character alphanumeric string", async () => {
    const { generateArtifactId } = await import("../artifacts");
    const id = generateArtifactId();
    expect(id).toHaveLength(8);
    expect(id).toMatch(/^[a-zA-Z0-9]+$/);
  });

  it("generates unique IDs on each call", async () => {
    const { generateArtifactId } = await import("../artifacts");
    const ids = new Set(Array.from({ length: 100 }, () => generateArtifactId()));
    // With 62^8 = ~218 trillion possibilities, 100 IDs should all be unique
    expect(ids.size).toBe(100);
  });
});
