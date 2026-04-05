import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import schema from "./schema";
import { modules } from "./test.setup";
import { hashApiKey } from "./apiKeyUtils";
import { MAX_CSV_FILE_SIZE } from "./csvFiles";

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
