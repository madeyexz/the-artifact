import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import schema from "../schema";
import { modules } from "./test.setup";
import { hashApiKey } from "../_lib/apiKeyUtils";
import { MAX_CSV_FILE_SIZE } from "../csvFiles";

async function seedUser(
  t: ReturnType<typeof convexTest>,
  opts?: { email?: string; apiKey?: string },
) {
  const email = opts?.email ?? "csv-files@example.com";
  const apiKey = opts?.apiKey ?? `artifact_${"c".repeat(64)}`;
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

async function createCsvFile(
  t: ReturnType<typeof convexTest>,
  apiKey: string,
  body: string,
  title?: string,
) {
  return await t.fetch("/v1/csv-files", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "text/csv",
      ...(title ? { "X-CSV-Title": title } : {}),
    },
    body,
  });
}

describe("POST /v1/csv-files", () => {
  it("requires auth, requires text/csv, validates size, and creates a stable public URL", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const unauthorized = await t.fetch("/v1/csv-files", {
      method: "POST",
      headers: { "Content-Type": "text/csv" },
      body: "name,value\nwidget,3\n",
    });
    expect(unauthorized.status).toBe(401);

    const wrongContentType = await t.fetch("/v1/csv-files", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ rows: [] }),
    });
    expect(wrongContentType.status).toBe(415);

    const emptyBody = await t.fetch("/v1/csv-files", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "text/csv",
      },
      body: "",
    });
    expect(emptyBody.status).toBe(400);

    const oversized = await t.fetch("/v1/csv-files", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "text/csv",
      },
      body: "x".repeat(MAX_CSV_FILE_SIZE + 1),
    });
    expect(oversized.status).toBe(413);

    const created = await t.fetch("/v1/csv-files", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "text/csv; charset=utf-8",
        "X-CSV-Title": "Inventory Export",
      },
      body: "sku,stock\nabc,12\nxyz,4\n",
    });

    expect(created.status).toBe(201);
    const body = await created.json();
    expect(body.id).toBeTypeOf("string");
    expect(body.url).toContain("/c/");
    expect(body.contentType).toBe("text/csv");
    expect(body.size).toBe(new TextEncoder().encode("sku,stock\nabc,12\nxyz,4\n").byteLength);

    const stored = await t.run(async (ctx) => {
      return await ctx.db
        .query("csvFiles")
        .withIndex("by_csvFileId", (q) => q.eq("csvFileId", body.id))
        .unique();
    });

    expect(stored?.title).toBe("Inventory Export");
    expect(stored?.content).toBe("sku,stock\nabc,12\nxyz,4\n");
    expect(stored?.byteSize).toBe(body.size);
  });
});

describe("GET /v1/csv-files", () => {
  it("lists CSV files only for the authenticated workspace", async () => {
    const t = convexTest(schema, modules);
    const first = await seedUser(t, {
      email: "csv-one@example.com",
      apiKey: `artifact_${"1".repeat(64)}`,
    });
    const second = await seedUser(t, {
      email: "csv-two@example.com",
      apiKey: `artifact_${"2".repeat(64)}`,
    });

    await createCsvFile(t, first.apiKey, "name,value\nfirst,1\n", "First CSV");
    await createCsvFile(t, second.apiKey, "name,value\nsecond,2\n", "Second CSV");

    const response = await t.fetch("/v1/csv-files", {
      method: "GET",
      headers: { Authorization: `Bearer ${first.apiKey}` },
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([
      expect.objectContaining({
        title: "First CSV",
        contentType: "text/csv",
      }),
    ]);
  });
});

describe("GET /c/:id", () => {
  it("serves raw CSV with CORS headers and returns 404 for missing or deleted files", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const create = await createCsvFile(t, apiKey, "sku,stock\nabc,12\n", "Public CSV");
    expect(create.status).toBe(201);
    const created = await create.json();

    const response = await t.fetch(created.url);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("sku,stock\nabc,12\n");
    expect(response.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(response.headers.get("Cross-Origin-Resource-Policy")).toBe("cross-origin");

    const missing = await t.fetch("/c/missing123");
    expect(missing.status).toBe(404);

    await t.run(async (ctx) => {
      const file = await ctx.db
        .query("csvFiles")
        .withIndex("by_csvFileId", (q) => q.eq("csvFileId", created.id))
        .unique();
      if (!file) {
        throw new Error("CSV file not found during test setup");
      }
      await ctx.db.patch(file._id, {
        deletedAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    const deleted = await t.fetch(created.url);
    expect(deleted.status).toBe(404);
  });
});

describe("PUT /v1/csv-files/:id and DELETE /v1/csv-files/:id", () => {
  it("replaces CSV content, soft deletes it, and removes it from reads", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const create = await createCsvFile(t, apiKey, "sku,stock\nabc,12\n", "Original CSV");
    expect(create.status).toBe(201);
    const created = await create.json();

    const update = await t.fetch(`/v1/csv-files/${created.id}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "text/csv; charset=utf-8",
        "X-CSV-Title": "Updated CSV",
      },
      body: "sku,stock\nxyz,9\n",
    });
    expect(update.status).toBe(200);
    expect(await update.json()).toEqual({
      id: created.id,
      url: created.url,
      contentType: "text/csv",
      size: new TextEncoder().encode("sku,stock\nxyz,9\n").byteLength,
      updated: true,
    });

    const stored = await t.run(async (ctx) => {
      return await ctx.db
        .query("csvFiles")
        .withIndex("by_csvFileId", (q) => q.eq("csvFileId", created.id))
        .unique();
    });
    expect(stored?.title).toBe("Updated CSV");
    expect(stored?.content).toBe("sku,stock\nxyz,9\n");

    const remove = await t.fetch(`/v1/csv-files/${created.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(remove.status).toBe(200);
    expect(await remove.json()).toEqual({ id: created.id, deleted: true });

    const list = await t.fetch("/v1/csv-files", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(list.status).toBe(200);
    expect(await list.json()).toEqual([]);

    const publicRead = await t.fetch(created.url);
    expect(publicRead.status).toBe(404);
  });

  it("returns 403 for cross-workspace mutations and 404 for missing files", async () => {
    const t = convexTest(schema, modules);
    const owner = await seedUser(t, {
      email: "csv-owner@example.com",
      apiKey: `artifact_${"a".repeat(64)}`,
    });
    const other = await seedUser(t, {
      email: "csv-other@example.com",
      apiKey: `artifact_${"b".repeat(64)}`,
    });

    const create = await createCsvFile(t, owner.apiKey, "sku,stock\nabc,12\n");
    expect(create.status).toBe(201);
    const created = await create.json();

    const forbiddenUpdate = await t.fetch(`/v1/csv-files/${created.id}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${other.apiKey}`,
        "Content-Type": "text/csv",
      },
      body: "sku,stock\nnope,0\n",
    });
    expect(forbiddenUpdate.status).toBe(403);

    const forbiddenDelete = await t.fetch(`/v1/csv-files/${created.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${other.apiKey}` },
    });
    expect(forbiddenDelete.status).toBe(403);

    const missingUpdate = await t.fetch("/v1/csv-files/missing123", {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${owner.apiKey}`,
        "Content-Type": "text/csv",
      },
      body: "sku,stock\nnone,0\n",
    });
    expect(missingUpdate.status).toBe(404);

    const missingDelete = await t.fetch("/v1/csv-files/missing123", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${owner.apiKey}` },
    });
    expect(missingDelete.status).toBe(404);
  });
});
