import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import schema from "./schema";
import { modules } from "./test.setup";
import { hashApiKey } from "./apiKeyUtils";

/**
 * Helper: create a verified user with an API key in the test DB.
 */
async function seedUser(
  t: ReturnType<typeof convexTest>,
  opts?: { plan?: "free" | "pro" },
) {
  const plan = opts?.plan ?? "free";
  const apiKey = `artifact_${"a".repeat(64)}`;
  const apiKeyHash = await hashApiKey(apiKey);

  const userId = await t.run(async (ctx) => {
    return await ctx.db.insert("users", {
      email: "test@example.com",
      apiKeyHash,
      plan,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  });

  return { userId, apiKey, apiKeyHash };
}

/** A minimal valid json-render spec. */
const MINIMAL_SPEC = {
  root: "r",
  elements: { r: { type: "div", text: "Hello from JSON" } },
};

/** A richer spec with nesting, props, and meta. */
const RICH_SPEC = {
  root: "page",
  meta: { title: "Test Page", style: "body { margin: 0; }" },
  elements: {
    page: {
      type: "div",
      props: { class: "container" },
      children: ["heading", "content"],
    },
    heading: { type: "h1", text: "Welcome" },
    content: { type: "p", text: "This is a test." },
  },
};

// ---------------------------------------------------------------------------
// POST /v1/artifacts with application/json
// ---------------------------------------------------------------------------
describe("POST /v1/artifacts — JSON input", () => {
  it("creates artifact from valid JSON spec (201)", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(MINIMAL_SPEC),
    });

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.id).toBeDefined();
    expect(body.url).toContain(`/a/${body.id}`);
  });

  it("stored HTML contains rendered content from JSON spec", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(MINIMAL_SPEC),
    });

    const { id } = await response.json();

    // Read stored HTML from the artifact
    const artifact = await t.run(async (ctx) => {
      return await ctx.db
        .query("artifacts")
        .withIndex("by_artifactId", (q) => q.eq("artifactId", id))
        .unique();
    });
    expect(artifact).not.toBeNull();

    const storedHtml = await t.run(async (ctx) => {
      const blob = await ctx.storage.get(artifact!.storageId);
      return blob ? await blob.text() : null;
    });

    expect(storedHtml).toContain("<!DOCTYPE html>");
    expect(storedHtml).toContain("Hello from JSON");
    expect(storedHtml).toContain("<div>");
  });

  it("stored HTML includes meta title and style", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(RICH_SPEC),
    });

    const { id } = await response.json();

    const artifact = await t.run(async (ctx) => {
      return await ctx.db
        .query("artifacts")
        .withIndex("by_artifactId", (q) => q.eq("artifactId", id))
        .unique();
    });

    const storedHtml = await t.run(async (ctx) => {
      const blob = await ctx.storage.get(artifact!.storageId);
      return blob ? await blob.text() : null;
    });

    expect(storedHtml).toContain("<title>Test Page</title>");
    expect(storedHtml).toContain("body { margin: 0; }");
    expect(storedHtml).toContain('<div class="container">');
    expect(storedHtml).toContain("<h1>Welcome</h1>");
    expect(storedHtml).toContain("<p>This is a test.</p>");
  });

  it("returns 400 for invalid JSON body", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "not valid json{{{",
    });

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toMatch(/invalid json/i);
  });

  it("returns 400 for JSON missing root", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ elements: { r: { type: "div" } } }),
    });

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toMatch(/root/i);
  });

  it("returns 400 for JSON with disallowed tag (script)", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        root: "r",
        elements: { r: { type: "script", text: "alert(1)" } },
      }),
    });

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toMatch(/disallowed/i);
  });

  it("returns 400 for empty JSON body", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "",
    });

    expect(response.status).toBe(400);
  });

  it("returns 401 without auth (same as text/html)", async () => {
    const t = convexTest(schema, modules);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(MINIMAL_SPEC),
    });

    expect(response.status).toBe(401);
  });

  it("returns 413 when rendered HTML exceeds size limit", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    // Create a spec with huge text content
    const bigText = "x".repeat(5 * 1024 * 1024);
    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        root: "r",
        elements: { r: { type: "div", text: bigText } },
      }),
    });

    expect(response.status).toBe(413);
  });

  it("emits artifact_created event for JSON artifacts", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);

    await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(MINIMAL_SPEC),
    });

    const events = await t.run(async (ctx) => {
      return await ctx.db.query("events").collect();
    });
    const created = events.filter((e) => e.type === "artifact_created");
    expect(created).toHaveLength(1);
    expect(created[0].userId).toEqual(userId);
  });

  it("respects quota for JSON artifacts (same as text/html)", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t, { plan: "free" });

    // Seed 3 artifacts (free limit)
    for (let i = 0; i < 3; i++) {
      const storageId = await t.run(async (ctx) => {
        return await ctx.storage.store(
          new Blob([`<html>${i}</html>`], { type: "text/html" }),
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

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(MINIMAL_SPEC),
    });

    expect(response.status).toBe(402);
  });

  it("still accepts text/html (backward compat)", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Still works</h1>",
    });

    expect(response.status).toBe(201);
  });

  it("creates artifact from catalog components (201)", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        root: "page",
        elements: {
          page: { type: "div", children: ["hero", "metrics"] },
          hero: {
            type: "hero",
            props: { title: "Dashboard", subtitle: "Overview" },
          },
          metrics: {
            type: "stat-grid",
            children: ["m1", "m2"],
          },
          m1: {
            type: "metric-card",
            props: { label: "Users", value: "1,234" },
          },
          m2: {
            type: "metric-card",
            props: { label: "Revenue", value: "$42K", trend: "+12%" },
          },
        },
      }),
    });

    expect(response.status).toBe(201);
    const { id } = await response.json();

    // Verify stored HTML contains expanded catalog content
    const artifact = await t.run(async (ctx) => {
      return await ctx.db
        .query("artifacts")
        .withIndex("by_artifactId", (q) => q.eq("artifactId", id))
        .unique();
    });
    const storedHtml = await t.run(async (ctx) => {
      const blob = await ctx.storage.get(artifact!.storageId);
      return blob ? await blob.text() : null;
    });

    expect(storedHtml).toContain("Dashboard");
    expect(storedHtml).toContain("Users");
    expect(storedHtml).toContain("1,234");
    expect(storedHtml).toContain("Revenue");
    expect(storedHtml).toContain("$42K");
    expect(storedHtml).toContain("+12%");
    expect(storedHtml).toContain("<!DOCTYPE html>");
  });

  it("creates artifact with data-table catalog component", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        root: "t",
        elements: {
          t: {
            type: "data-table",
            props: {
              columns: ["Name", "Status"],
              rows: [
                ["API v2", "Live"],
                ["Auth", "Beta"],
              ],
            },
          },
        },
      }),
    });

    expect(response.status).toBe(201);
    const { id } = await response.json();

    const artifact = await t.run(async (ctx) => {
      return await ctx.db
        .query("artifacts")
        .withIndex("by_artifactId", (q) => q.eq("artifactId", id))
        .unique();
    });
    const storedHtml = await t.run(async (ctx) => {
      const blob = await ctx.storage.get(artifact!.storageId);
      return blob ? await blob.text() : null;
    });

    expect(storedHtml).toContain("<table");
    expect(storedHtml).toContain("Name");
    expect(storedHtml).toContain("API v2");
    expect(storedHtml).toContain("Beta");
  });

  it("returns 415 for unsupported Content-Type (text/plain)", async () => {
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
  });
});

// ---------------------------------------------------------------------------
// PUT /v1/artifacts/:id with application/json
// ---------------------------------------------------------------------------
describe("PUT /v1/artifacts/:id — JSON input", () => {
  /** Helper: create an artifact via text/html POST and return its id. */
  async function createArtifact(
    t: ReturnType<typeof convexTest>,
    apiKey: string,
  ): Promise<string> {
    const res = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Original</h1>",
    });
    const { id } = await res.json();
    return id;
  }

  it("updates artifact from valid JSON spec (200)", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);
    const artifactId = await createArtifact(t, apiKey);

    const response = await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(MINIMAL_SPEC),
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.id).toBe(artifactId);
    expect(body.updated).toBe(true);
  });

  it("stored HTML is updated with rendered JSON content", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);
    const artifactId = await createArtifact(t, apiKey);

    await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        root: "r",
        elements: { r: { type: "h2", text: "Updated via JSON" } },
      }),
    });

    const artifact = await t.run(async (ctx) => {
      return await ctx.db
        .query("artifacts")
        .withIndex("by_artifactId", (q) => q.eq("artifactId", artifactId))
        .unique();
    });

    const storedHtml = await t.run(async (ctx) => {
      const blob = await ctx.storage.get(artifact!.storageId);
      return blob ? await blob.text() : null;
    });

    expect(storedHtml).toContain("<!DOCTYPE html>");
    expect(storedHtml).toContain("<h2>Updated via JSON</h2>");
    expect(storedHtml).not.toContain("Original");
  });

  it("returns 400 for invalid JSON on PUT", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);
    const artifactId = await createArtifact(t, apiKey);

    const response = await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "{bad json",
    });

    expect(response.status).toBe(400);
  });

  it("returns 400 for spec validation errors on PUT", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);
    const artifactId = await createArtifact(t, apiKey);

    const response = await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        root: "r",
        elements: { r: { type: "script" } },
      }),
    });

    expect(response.status).toBe(400);
  });

  it("PUT still accepts text/html (backward compat)", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);
    const artifactId = await createArtifact(t, apiKey);

    const response = await t.fetch(`/v1/artifacts/${artifactId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Still works on PUT</h1>",
    });

    expect(response.status).toBe(200);
  });
});
