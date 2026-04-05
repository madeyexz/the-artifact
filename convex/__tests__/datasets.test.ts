import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import schema from "../schema";
import { modules } from "./test.setup";
import { hashApiKey } from "../_lib/apiKeyUtils";
import { MAX_DATASET_PAYLOAD_SIZE } from "../datasets";

async function seedUser(
  t: ReturnType<typeof convexTest>,
  opts?: { email?: string; apiKey?: string },
) {
  const email = opts?.email ?? "datasets@example.com";
  const apiKey = opts?.apiKey ?? `artifact_${"d".repeat(64)}`;
  const apiKeyHash = await hashApiKey(apiKey);

  const userId = await t.run(async (ctx) => {
    return await ctx.db.insert("users", {
      email,
      apiKeyHash,
      plan: "free",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  });

  return { userId, apiKey };
}

describe("POST /v1/datasets", () => {
  it("creates a dataset and returns a stable public URL", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/datasets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "inventory",
        title: "Inventory",
        data: { rows: [{ sku: "abc", stock: 12 }] },
      }),
    });

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.name).toBe("inventory");
    expect(body.url).toContain("/d/");
    expect(body.url).toContain("/inventory.json");

    const stored = await t.run(async (ctx) => {
      return await ctx.db
        .query("datasets")
        .withIndex("by_datasetId", (q) => q.eq("datasetId", body.id))
        .unique();
    });

    expect(stored?.name).toBe("inventory");
    expect(stored?.title).toBe("Inventory");
    expect(stored?.data).toEqual({ rows: [{ sku: "abc", stock: 12 }] });
  });

  it("rejects invalid names, invalid JSON, and oversized payloads", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const invalidName = await t.fetch("/v1/datasets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "Bad Name",
        data: { ok: true },
      }),
    });
    expect(invalidName.status).toBe(400);

    const invalidJson = await t.fetch("/v1/datasets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: "{not-json",
    });
    expect(invalidJson.status).toBe(400);

    const oversized = await t.fetch("/v1/datasets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "too-big",
        data: {
          text: "x".repeat(MAX_DATASET_PAYLOAD_SIZE),
        },
      }),
    });
    expect(oversized.status).toBe(413);
  });

  it("rejects duplicate dataset names within a workspace", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const payload = JSON.stringify({
      name: "settings",
      data: { theme: "dark" },
    });

    const first = await t.fetch("/v1/datasets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: payload,
    });
    expect(first.status).toBe(201);

    const second = await t.fetch("/v1/datasets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: payload,
    });
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({ error: "Dataset name already exists" });
  });
});

describe("GET /v1/datasets", () => {
  it("lists datasets only for the authenticated workspace", async () => {
    const t = convexTest(schema, modules);
    const first = await seedUser(t, {
      email: "one@example.com",
      apiKey: `artifact_${"1".repeat(64)}`,
    });
    const second = await seedUser(t, {
      email: "two@example.com",
      apiKey: `artifact_${"2".repeat(64)}`,
    });

    await t.fetch("/v1/datasets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${first.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "first-only",
        data: { owner: "one" },
      }),
    });

    await t.fetch("/v1/datasets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${second.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "second-only",
        data: { owner: "two" },
      }),
    });

    const response = await t.fetch("/v1/datasets", {
      method: "GET",
      headers: { Authorization: `Bearer ${first.apiKey}` },
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([
      expect.objectContaining({
        name: "first-only",
      }),
    ]);
  });
});

describe("PUT /v1/datasets/:name and DELETE /v1/datasets/:name", () => {
  it("replaces the dataset payload and soft deletes it", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const create = await t.fetch("/v1/datasets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "catalog",
        title: "Original",
        data: { rows: [{ id: 1 }] },
      }),
    });
    expect(create.status).toBe(201);

    const update = await t.fetch("/v1/datasets/catalog", {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        title: "Updated",
        data: [{ id: 2 }, { id: 3 }],
      }),
    });
    expect(update.status).toBe(200);
    expect(await update.json()).toEqual(
      expect.objectContaining({
        name: "catalog",
        updated: true,
      }),
    );

    const stored = await t.run(async (ctx) => {
      const user = await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", "datasets@example.com"))
        .unique();
      const workspace = user?.defaultWorkspaceId
        ? await ctx.db.get(user.defaultWorkspaceId)
        : null;
      if (!workspace) {
        return null;
      }
      return await ctx.db
        .query("datasets")
        .withIndex("by_workspaceId_and_name", (q) =>
          q.eq("workspaceId", workspace._id).eq("name", "catalog"),
        )
        .unique();
    });

    expect(stored?.title).toBe("Updated");
    expect(stored?.data).toEqual([{ id: 2 }, { id: 3 }]);

    const deleted = await t.fetch("/v1/datasets/catalog", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(deleted.status).toBe(200);
    expect(await deleted.json()).toEqual({ name: "catalog", deleted: true });

    const list = await t.fetch("/v1/datasets", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(await list.json()).toEqual([]);
  });
});

describe("GET /d/:workspaceId/:name.json", () => {
  it("serves JSON with CORS headers and returns 404 for missing or deleted datasets", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const create = await t.fetch("/v1/datasets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "public-feed",
        data: { posts: [{ title: "Hello" }] },
      }),
    });
    const created = await create.json();

    const response = await t.fetch(created.url, { method: "GET" });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/json; charset=utf-8");
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(await response.json()).toEqual({ posts: [{ title: "Hello" }] });

    await t.fetch("/v1/datasets/public-feed", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    const deleted = await t.fetch(created.url, { method: "GET" });
    expect(deleted.status).toBe(404);

    const missing = await t.fetch("/d/missing-workspace/unknown.json", {
      method: "GET",
    });
    expect(missing.status).toBe(404);
  });
});
