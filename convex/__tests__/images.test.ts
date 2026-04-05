import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import schema from "../schema";
import { modules } from "./test.setup";
import { hashApiKey } from "../_lib/apiKeyUtils";
import { MAX_IMAGE_PAYLOAD_SIZE } from "../images";

async function seedUser(
  t: ReturnType<typeof convexTest>,
  opts?: { plan?: "free" | "pro"; email?: string },
) {
  const plan = opts?.plan ?? "free";
  const email = opts?.email ?? "images@example.com";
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

  return { userId, apiKey };
}

describe("POST /v1/images", () => {
  it("returns 401 without Authorization header", async () => {
    const t = convexTest(schema, modules);

    const response = await t.fetch("/v1/images", {
      method: "POST",
      headers: { "Content-Type": "image/png" },
      body: new Uint8Array([137, 80, 78, 71]),
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  });

  it("returns 415 for unsupported content type", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/images", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "text/plain",
      },
      body: "not-an-image",
    });

    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({
      error:
        "Content-Type must be one of: image/png, image/jpeg, image/webp, image/gif, image/avif",
    });
  });

  it("returns 400 for an empty request body", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/images", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "image/png",
      },
      body: new Uint8Array(),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Request body must not be empty",
    });
  });

  it("returns 413 when the image payload is too large", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const oversized = new Uint8Array(MAX_IMAGE_PAYLOAD_SIZE + 1);
    oversized[0] = 137;

    const response = await t.fetch("/v1/images", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "image/png",
      },
      body: oversized,
    });

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({
      error: `Payload too large. Maximum size is ${MAX_IMAGE_PAYLOAD_SIZE} bytes`,
    });
  });

  it("stores the image and returns a stable public URL", async () => {
    const t = convexTest(schema, modules);
    const { apiKey, userId } = await seedUser(t);
    const bytes = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);

    const response = await t.fetch("/v1/images", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "image/png",
      },
      body: bytes,
    });

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.id).toEqual(expect.any(String));
    expect(body.url).toContain(`/i/${body.id}`);
    expect(body.contentType).toBe("image/png");
    expect(body.size).toBe(bytes.byteLength);

    const stored = await t.run(async (ctx) => {
      return await ctx.db
        .query("images")
        .withIndex("by_imageId", (q) => q.eq("imageId", body.id))
        .unique();
    });

    expect(stored?.ownerId).toBe(userId);
    expect(stored?.contentType).toBe("image/png");
    expect(stored?.byteSize).toBe(bytes.byteLength);

    const storedBytes = await t.run(async (ctx) => {
      if (!stored) {
        return null;
      }
      const blob = await ctx.storage.get(stored.storageId);
      if (!blob) {
        return null;
      }
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    });
    expect(storedBytes).toEqual(Array.from(bytes));
  });
});

describe("GET /v1/images", () => {
  it("lists the caller's uploaded images", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const create = async (contentType: string, body: number[]) => {
      const response = await t.fetch("/v1/images", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": contentType,
        },
        body: Buffer.from(body),
      });
      expect(response.status).toBe(201);
      return await response.json();
    };

    const one = await create("image/png", [137, 80, 78, 71]);
    const two = await create("image/webp", [82, 73, 70, 70]);

    const response = await t.fetch("/v1/images", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: one.id,
          url: expect.stringContaining(`/i/${one.id}`),
          contentType: "image/png",
        }),
        expect.objectContaining({
          id: two.id,
          url: expect.stringContaining(`/i/${two.id}`),
          contentType: "image/webp",
        }),
      ]),
    );
  });
});

describe("DELETE /v1/images/:id", () => {
  it("soft-deletes an owned image", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const createResponse = await t.fetch("/v1/images", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "image/png",
      },
      body: Uint8Array.from([137, 80, 78, 71]),
    });
    const created = await createResponse.json();

    const deleteResponse = await t.fetch(`/v1/images/${created.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    expect(deleteResponse.status).toBe(200);
    expect(await deleteResponse.json()).toEqual({ id: created.id, deleted: true });

    const listResponse = await t.fetch("/v1/images", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(await listResponse.json()).toEqual([]);
  });
});

describe("GET /i/:id", () => {
  it("serves the stored image bytes with the original content type", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);
    const bytes = Uint8Array.from([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80]);

    const createResponse = await t.fetch("/v1/images", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "image/webp",
      },
      body: bytes,
    });
    const created = await createResponse.json();

    const response = await t.fetch(`/i/${created.id}`, { method: "GET" });

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");

    const servedBytes = new Uint8Array(await response.arrayBuffer());
    expect(Array.from(servedBytes)).toEqual(Array.from(bytes));
  });

  it("returns 404 for missing or deleted images", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const missing = await t.fetch("/i/does-not-exist", { method: "GET" });
    expect(missing.status).toBe(404);

    const createResponse = await t.fetch("/v1/images", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "image/png",
      },
      body: Uint8Array.from([137, 80, 78, 71]),
    });
    const created = await createResponse.json();

    await t.fetch(`/v1/images/${created.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    const deleted = await t.fetch(`/i/${created.id}`, { method: "GET" });
    expect(deleted.status).toBe(404);
  });
});
