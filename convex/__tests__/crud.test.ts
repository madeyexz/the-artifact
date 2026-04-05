import { convexTest } from "convex-test";
import { describe, it, expect, vi } from "vitest";
import schema from "../schema";
import { modules } from "./test.setup";
import { hashApiKey } from "../_lib/apiKeyUtils";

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
  // Use different keys for different users to avoid collision
  const keyPart = email.replace(/[^a-z0-9]/g, "");
  const apiKey = `artifact_${keyPart.padEnd(64, "a").slice(0, 64)}`;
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
 * Returns the artifact record info.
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
  const artifactId = opts?.artifactId ?? `art${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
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

// ==========================================
// PUT /v1/artifacts/:id
// ==========================================
describe("PUT /v1/artifacts/:id", () => {
  // --- VAL-API-019: Update without auth returns 401 ---
  it("returns 401 without Authorization header", async () => {
    const t = convexTest(schema, modules);
    const response = await t.fetch("/v1/artifacts/someid", {
      method: "PUT",
      headers: { "Content-Type": "text/html" },
      body: "<h1>Updated</h1>",
    });
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body).toEqual({ error: "Unauthorized" });
  });

  // --- VAL-API-019: Invalid key returns 401 ---
  it("returns 401 with invalid API key", async () => {
    const t = convexTest(schema, modules);
    await seedUser(t);
    const response = await t.fetch("/v1/artifacts/someid", {
      method: "PUT",
      headers: {
        "Content-Type": "text/html",
        Authorization: "Bearer artifact_invalidkey",
      },
      body: "<h1>Updated</h1>",
    });
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body).toEqual({ error: "Unauthorized" });
  });

  // --- VAL-API-041: Wrong Content-Type returns 415 ---
  it("returns 415 with wrong Content-Type", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);
    const response = await t.fetch("/v1/artifacts/someid", {
      method: "PUT",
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

  // --- VAL-API-040: Empty body returns 400 ---
  it("returns 400 with empty body", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);
    const response = await t.fetch("/v1/artifacts/someid", {
      method: "PUT",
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

  // --- VAL-API-018: Non-existent artifact returns 404 ---
  it("returns 404 for non-existent artifact", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);
    const response = await t.fetch("/v1/artifacts/nonexistent", {
      method: "PUT",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Updated</h1>",
    });
    expect(response.status).toBe(404);
    const body = await response.json();
    expect(body).toEqual({ error: "Artifact not found" });
  });

  // --- VAL-API-017: Non-owner gets 403 ---
  it("returns 403 when non-owner tries to update", async () => {
    const t = convexTest(schema, modules);
    const { userId: ownerId } = await seedUser(t, { email: "owner@example.com" });
    const { apiKey: otherApiKey } = await seedUser(t, { email: "other@example.com" });
    const { artifactId } = await seedArtifact(t, ownerId);

    const response = await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${otherApiKey}`,
      },
      body: "<h1>Hacked</h1>",
    });
    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body).toEqual({ error: "Forbidden" });
  });

  // --- VAL-API-042: Soft-deleted artifact cannot be updated ---
  it("returns 404 for soft-deleted artifact", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);
    const { artifactId } = await seedArtifact(t, userId, {
      deletedAt: Date.now() - 1000,
    });

    const response = await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Updated</h1>",
    });
    expect(response.status).toBe(404);
    const body = await response.json();
    expect(body).toEqual({ error: "Artifact not found" });
  });

  // --- VAL-API-015: Owner can update, returns { id, url, updated: true } ---
  it("owner can update artifact, returns { id, url, updated: true }", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);
    const { artifactId } = await seedArtifact(t, userId);

    const response = await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Updated Content</h1>",
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.id).toBe(artifactId);
    expect(body.url).toContain(`/a/${artifactId}`);
    expect(body.updated).toBe(true);
  });

  // --- VAL-API-016: Update replaces stored HTML ---
  it("replaces stored HTML after update", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);
    const originalHtml = "<h1>Original</h1>";
    const updatedHtml = "<h1>Updated</h1>";
    const { artifactId } = await seedArtifact(t, userId, { html: originalHtml });

    // Update the artifact
    await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: updatedHtml,
    });

    // Verify the served content is updated
    const response = await t.fetch(`/a/${artifactId}`, { method: "GET" });
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body).toBe(updatedHtml);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    vi.useRealTimers();
  });

  // --- VAL-API-020: Update emits artifact_updated event ---
  it("emits artifact_updated event on successful update", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);
    const { artifactId } = await seedArtifact(t, userId);

    await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Updated</h1>",
    });

    const events = await t.run(async (ctx) => {
      return await ctx.db.query("events").collect();
    });
    const updatedEvents = events.filter((e) => e.type === "artifact_updated");
    expect(updatedEvents).toHaveLength(1);
    expect(updatedEvents[0].userId).toEqual(userId);
    expect(updatedEvents[0].artifactId).toBe(artifactId);
  });

  // --- VAL-API-021: Update changes updatedAt ---
  it("updates updatedAt timestamp after update", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);
    const { artifactId, docId } = await seedArtifact(t, userId);

    const before = await t.run(async (ctx) => {
      return await ctx.db.get(docId);
    });
    const previousUpdatedAt = before!.updatedAt;

    // Advance fake timer to ensure timestamp differs
    vi.advanceTimersByTime(10);

    await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Updated</h1>",
    });

    const after = await t.run(async (ctx) => {
      return await ctx.db.get(docId);
    });
    expect(after!.updatedAt).toBeGreaterThan(previousUpdatedAt);
  });
});

// ==========================================
// GET /v1/artifacts
// ==========================================
describe("GET /v1/artifacts", () => {
  // --- VAL-API-025: No auth returns 401 ---
  it("returns 401 without Authorization header", async () => {
    const t = convexTest(schema, modules);
    const response = await t.fetch("/v1/artifacts", {
      method: "GET",
    });
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body).toEqual({ error: "Unauthorized" });
  });

  // --- VAL-API-023: Empty returns [] ---
  it("returns empty array when user has no artifacts", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);
    const response = await t.fetch("/v1/artifacts", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual([]);
  });

  // --- VAL-API-022: Returns own artifacts only ---
  it("returns only the caller's artifacts", async () => {
    const t = convexTest(schema, modules);
    const { userId: user1Id, apiKey: apiKey1 } = await seedUser(t, { email: "user1@example.com" });
    const { userId: user2Id } = await seedUser(t, { email: "user2@example.com" });

    await seedArtifact(t, user1Id, { artifactId: "user1art1" });
    await seedArtifact(t, user1Id, { artifactId: "user1art2" });
    await seedArtifact(t, user2Id, { artifactId: "user2art1" });

    const response = await t.fetch("/v1/artifacts", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey1}` },
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toHaveLength(2);
    const ids = body.map((a: any) => a.id);
    expect(ids).toContain("user1art1");
    expect(ids).toContain("user1art2");
    expect(ids).not.toContain("user2art1");
  });

  // --- VAL-API-024: Excludes deleted ---
  it("excludes soft-deleted artifacts from listing", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);

    await seedArtifact(t, userId, { artifactId: "active1" });
    await seedArtifact(t, userId, {
      artifactId: "deleted1",
      deletedAt: Date.now() - 1000,
    });

    const response = await t.fetch("/v1/artifacts", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toHaveLength(1);
    expect(body[0].id).toBe("active1");
  });

  // --- VAL-API-026: Includes id, url, createdAt, updatedAt ---
  it("includes id, url, createdAt, updatedAt in each artifact", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);
    await seedArtifact(t, userId, { artifactId: "meta1" });

    const response = await t.fetch("/v1/artifacts", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toHaveLength(1);

    const artifact = body[0];
    expect(artifact.id).toBe("meta1");
    expect(artifact.url).toContain("/a/meta1");
    expect(typeof artifact.createdAt).toBe("number");
    expect(typeof artifact.updatedAt).toBe("number");
  });

  // --- Excludes expired artifacts from listing ---
  it("excludes expired artifacts from listing", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);

    await seedArtifact(t, userId, { artifactId: "fresh1" });
    await seedArtifact(t, userId, {
      artifactId: "expired1",
      expiresAt: Date.now() - 1000,
    });

    const response = await t.fetch("/v1/artifacts", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toHaveLength(1);
    expect(body[0].id).toBe("fresh1");
  });
});

// ==========================================
// DELETE /v1/artifacts/:id
// ==========================================
describe("DELETE /v1/artifacts/:id", () => {
  // --- VAL-API-031: No auth returns 401 ---
  it("returns 401 without Authorization header", async () => {
    const t = convexTest(schema, modules);
    const response = await t.fetch("/v1/artifacts/someid", {
      method: "DELETE",
    });
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body).toEqual({ error: "Unauthorized" });
  });

  // --- VAL-API-030: Non-existent returns 404 ---
  it("returns 404 for non-existent artifact", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);
    const response = await t.fetch("/v1/artifacts/nonexistent", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(response.status).toBe(404);
    const body = await response.json();
    expect(body).toEqual({ error: "Artifact not found" });
  });

  // --- VAL-API-029: Non-owner gets 403 ---
  it("returns 403 when non-owner tries to delete", async () => {
    const t = convexTest(schema, modules);
    const { userId: ownerId } = await seedUser(t, { email: "owner@example.com" });
    const { apiKey: otherApiKey } = await seedUser(t, { email: "other@example.com" });
    const { artifactId } = await seedArtifact(t, ownerId);

    const response = await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${otherApiKey}` },
    });
    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body).toEqual({ error: "Forbidden" });
  });

  // --- VAL-API-027: Owner can delete, returns 200 ---
  it("owner can delete artifact, returns 200 with success", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);
    const { artifactId } = await seedArtifact(t, userId);

    const response = await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({ id: artifactId, deleted: true });
  });

  // --- VAL-API-028: Delete is soft delete (deletedAt set) ---
  it("sets deletedAt on the artifact (soft delete)", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);
    const { artifactId, docId } = await seedArtifact(t, userId);

    await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    const artifact = await t.run(async (ctx) => {
      return await ctx.db.get(docId);
    });
    expect(artifact).not.toBeNull();
    expect(artifact!.deletedAt).toBeDefined();
    expect(artifact!.deletedAt).toBeGreaterThan(0);
  });

  // --- VAL-API-032: Delete emits artifact_deleted event ---
  it("emits artifact_deleted event on successful delete", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);
    const { artifactId } = await seedArtifact(t, userId);

    await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    const events = await t.run(async (ctx) => {
      return await ctx.db.query("events").collect();
    });
    const deletedEvents = events.filter((e) => e.type === "artifact_deleted");
    expect(deletedEvents).toHaveLength(1);
    expect(deletedEvents[0].userId).toEqual(userId);
    expect(deletedEvents[0].artifactId).toBe(artifactId);
  });

  // --- VAL-API-033: Deleted artifact no longer serves publicly ---
  it("deleted artifact returns 404 on public serving", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);
    const { artifactId } = await seedArtifact(t, userId);

    // Verify it serves first
    const beforeResponse = await t.fetch(`/a/${artifactId}`, { method: "GET" });
    expect(beforeResponse.status).toBe(200);
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    // Delete
    await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    // Deleted artifacts redirect to the branded not-found page.
    const afterResponse = await t.fetch(`/a/${artifactId}`, { method: "GET" });
    expect(afterResponse.status).toBe(302);
    expect(afterResponse.headers.get("Location")).toContain("/artifact-not-found");
    vi.useRealTimers();
  });

  // --- VAL-API-034: Delete frees quota slot ---
  it("deleting an artifact frees a quota slot for new creation", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t, { plan: "free" });

    // Seed 3 artifacts (at limit)
    const { artifactId: toDelete } = await seedArtifact(t, userId, { artifactId: "todelete" });
    await seedArtifact(t, userId, { artifactId: "keep1" });
    await seedArtifact(t, userId, { artifactId: "keep2" });

    // Verify can't create more
    const blockedResponse = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Blocked</h1>",
    });
    expect(blockedResponse.status).toBe(402);

    // Delete one
    const deleteResponse = await t.fetch(`/v1/artifacts/${toDelete}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(deleteResponse.status).toBe(200);

    // Now should be able to create
    const newResponse = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>New artifact</h1>",
    });
    expect(newResponse.status).toBe(201);
  });

  // --- Cannot delete already-deleted artifact ---
  it("returns 404 when trying to delete an already-deleted artifact", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);
    const { artifactId } = await seedArtifact(t, userId, {
      deletedAt: Date.now() - 1000,
    });

    const response = await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(response.status).toBe(404);
  });
});

// ==========================================
// Cross-cutting: Revoked key
// ==========================================
describe("Revoked/regenerated key returns 401", () => {
  // --- VAL-API-035: Revoked key returns 401 ---
  it("returns 401 on PUT with revoked API key", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey: oldKey } = await seedUser(t);
    const { artifactId } = await seedArtifact(t, userId);

    // Regenerate key — simulate by changing the hash in the DB
    const newApiKey = `artifact_${"b".repeat(64)}`;
    const newHash = await hashApiKey(newApiKey);
    await t.run(async (ctx) => {
      await ctx.db.patch(userId, { apiKeyHash: newHash });
    });

    // Old key should fail on PUT
    const response = await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${oldKey}`,
      },
      body: "<h1>Should fail</h1>",
    });
    expect(response.status).toBe(401);
  });

  it("returns 401 on GET list with revoked API key", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey: oldKey } = await seedUser(t);

    const newApiKey = `artifact_${"c".repeat(64)}`;
    const newHash = await hashApiKey(newApiKey);
    await t.run(async (ctx) => {
      await ctx.db.patch(userId, { apiKeyHash: newHash });
    });

    const response = await t.fetch("/v1/artifacts", {
      method: "GET",
      headers: { Authorization: `Bearer ${oldKey}` },
    });
    expect(response.status).toBe(401);
  });

  it("returns 401 on DELETE with revoked API key", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey: oldKey } = await seedUser(t);
    const { artifactId } = await seedArtifact(t, userId);

    const newApiKey = `artifact_${"d".repeat(64)}`;
    const newHash = await hashApiKey(newApiKey);
    await t.run(async (ctx) => {
      await ctx.db.patch(userId, { apiKeyHash: newHash });
    });

    const response = await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${oldKey}` },
    });
    expect(response.status).toBe(401);
  });
});

// ==========================================
// Error response consistency
// ==========================================
describe("Error responses have consistent JSON format", () => {
  it("all CRUD error responses return { error: string }", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);
    await seedArtifact(t, userId, { artifactId: "owned1" });

    // PUT 401
    const put401 = await t.fetch("/v1/artifacts/owned1", {
      method: "PUT",
      headers: { "Content-Type": "text/html" },
      body: "<h1>No auth</h1>",
    });
    const put401Body = await put401.json();
    expect(put401Body).toHaveProperty("error");
    expect(typeof put401Body.error).toBe("string");

    // PUT 415
    const put415 = await t.fetch("/v1/artifacts/owned1", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "{}",
    });
    const put415Body = await put415.json();
    expect(put415Body).toHaveProperty("error");
    expect(typeof put415Body.error).toBe("string");

    // PUT 404
    const put404 = await t.fetch("/v1/artifacts/nonexistent", {
      method: "PUT",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>test</h1>",
    });
    const put404Body = await put404.json();
    expect(put404Body).toHaveProperty("error");
    expect(typeof put404Body.error).toBe("string");

    // GET 401
    const get401 = await t.fetch("/v1/artifacts", { method: "GET" });
    const get401Body = await get401.json();
    expect(get401Body).toHaveProperty("error");
    expect(typeof get401Body.error).toBe("string");

    // DELETE 401
    const del401 = await t.fetch("/v1/artifacts/someid", { method: "DELETE" });
    const del401Body = await del401.json();
    expect(del401Body).toHaveProperty("error");
    expect(typeof del401Body.error).toBe("string");

    // DELETE 404
    const del404 = await t.fetch("/v1/artifacts/nonexistent", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    const del404Body = await del404.json();
    expect(del404Body).toHaveProperty("error");
    expect(typeof del404Body.error).toBe("string");
  });
});
