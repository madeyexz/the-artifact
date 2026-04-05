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
  const plan = opts?.plan ?? "pro";
  const email = opts?.email ?? "test@example.com";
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
 */
async function seedArtifact(
  t: ReturnType<typeof convexTest>,
  userId: any,
  opts?: {
    artifactId?: string;
    title?: string;
    html?: string;
  },
) {
  const artifactId =
    opts?.artifactId ??
    `art${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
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
      title: opts?.title,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      viewCount: 0,
    });
  });

  return { artifactId, storageId, docId };
}

// ==========================================
// POST /v1/artifacts — title via header
// ==========================================
describe("POST /v1/artifacts — X-Artifact-Title header", () => {
  it("stores title when X-Artifact-Title header is provided", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
        "X-Artifact-Title": "My Dashboard",
      },
      body: "<html><body><h1>Hello</h1></body></html>",
    });
    expect(response.status).toBe(201);
    const body = await response.json();
    const artifactId = body.id;

    // Verify title is stored in the DB
    const artifact = await t.run(async (ctx) => {
      return await ctx.db
        .query("artifacts")
        .withIndex("by_artifactId", (q) => q.eq("artifactId", artifactId))
        .unique();
    });
    expect(artifact).not.toBeNull();
    expect(artifact!.title).toBe("My Dashboard");
  });

  it("creates artifact without title when header is omitted", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<html><body><h1>Hello</h1></body></html>",
    });
    expect(response.status).toBe(201);
    const body = await response.json();

    const artifact = await t.run(async (ctx) => {
      return await ctx.db
        .query("artifacts")
        .withIndex("by_artifactId", (q) => q.eq("artifactId", body.id))
        .unique();
    });
    expect(artifact).not.toBeNull();
    expect(artifact!.title).toBeUndefined();
  });
});

// ==========================================
// PUT /v1/artifacts/:id — title via header
// ==========================================
describe("PUT /v1/artifacts/:id — X-Artifact-Title header", () => {
  it("updates title when X-Artifact-Title header is provided", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);
    const { artifactId, docId } = await seedArtifact(t, userId, {
      title: "Old Title",
    });

    const response = await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
        "X-Artifact-Title": "New Title",
      },
      body: "<html><body><h1>Updated</h1></body></html>",
    });
    expect(response.status).toBe(200);

    const artifact = await t.run(async (ctx) => {
      return await ctx.db.get(docId);
    });
    expect(artifact!.title).toBe("New Title");
  });

  it("preserves existing title when header is omitted on update", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);
    const { artifactId, docId } = await seedArtifact(t, userId, {
      title: "Keep This",
    });

    const response = await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<html><body><h1>Updated</h1></body></html>",
    });
    expect(response.status).toBe(200);

    const artifact = await t.run(async (ctx) => {
      return await ctx.db.get(docId);
    });
    expect(artifact!.title).toBe("Keep This");
  });
});

// ==========================================
// GET /v1/artifacts — title in response
// ==========================================
describe("GET /v1/artifacts — title in response", () => {
  it("returns title in list response when set", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);
    await seedArtifact(t, userId, {
      artifactId: "titled1",
      title: "My Page",
    });

    const response = await t.fetch("/v1/artifacts", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toHaveLength(1);
    expect(body[0].title).toBe("My Page");
  });

  it("returns null title when not set", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);
    await seedArtifact(t, userId, { artifactId: "untitled1" });

    const response = await t.fetch("/v1/artifacts", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toHaveLength(1);
    expect(body[0].title).toBeNull();
  });
});

// ==========================================
// End-to-end: POST with title → GET returns it
// ==========================================
describe("End-to-end title flow", () => {
  it("POST with title → GET list includes it", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    // Create with title
    const createResponse = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
        "X-Artifact-Title": "E2E Test Page",
      },
      body: "<html><body>e2e</body></html>",
    });
    expect(createResponse.status).toBe(201);

    // List should include title
    const listResponse = await t.fetch("/v1/artifacts", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(listResponse.status).toBe(200);
    const artifacts = await listResponse.json();
    expect(artifacts).toHaveLength(1);
    expect(artifacts[0].title).toBe("E2E Test Page");
  });

  it("POST without title → PUT with title → GET returns updated title", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    // Create without title
    const createResponse = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<html><body>no title</body></html>",
    });
    expect(createResponse.status).toBe(201);
    const { id: artifactId } = await createResponse.json();

    // Update with title
    const updateResponse = await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
        "X-Artifact-Title": "Added Later",
      },
      body: "<html><body>updated</body></html>",
    });
    expect(updateResponse.status).toBe(200);

    // List should show the title
    const listResponse = await t.fetch("/v1/artifacts", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    const artifacts = await listResponse.json();
    expect(artifacts).toHaveLength(1);
    expect(artifacts[0].title).toBe("Added Later");
  });
});
