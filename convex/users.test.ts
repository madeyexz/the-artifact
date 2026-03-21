import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import { api, internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import schema from "./schema";
import { modules } from "./test.setup";

describe("createOrGetUser", () => {
  it("creates a new user with the given email", async () => {
    const t = convexTest(schema, modules);
    const userId = await t.mutation(api.users.createOrGetUser, {
      email: "test@example.com",
    });
    expect(userId).toBeDefined();

    const user = (await t.run(async (ctx) => {
      return await ctx.db.get(userId);
    })) as Doc<"users"> | null;
    expect(user).toMatchObject({
      email: "test@example.com",
      plan: "free",
    });
    expect(user!.createdAt).toBeTypeOf("number");
    expect(user!.updatedAt).toBeTypeOf("number");
  });

  it("returns existing user for same email", async () => {
    const t = convexTest(schema, modules);
    const userId1 = await t.mutation(api.users.createOrGetUser, {
      email: "test@example.com",
    });
    const userId2 = await t.mutation(api.users.createOrGetUser, {
      email: "test@example.com",
    });
    expect(userId1).toBe(userId2);
  });

  it("defaults new user to free plan", async () => {
    const t = convexTest(schema, modules);
    const userId = await t.mutation(api.users.createOrGetUser, {
      email: "free@example.com",
    });
    const user = (await t.run(async (ctx) => {
      return await ctx.db.get(userId);
    })) as Doc<"users"> | null;
    expect(user!.plan).toBe("free");
  });

  it("creates user without emailVerifiedAt or apiKeyHash", async () => {
    const t = convexTest(schema, modules);
    const userId = await t.mutation(api.users.createOrGetUser, {
      email: "new@example.com",
    });
    const user = (await t.run(async (ctx) => {
      return await ctx.db.get(userId);
    })) as Doc<"users"> | null;
    expect(user!.emailVerifiedAt).toBeUndefined();
    expect(user!.apiKeyHash).toBeUndefined();
  });
});

describe("getUserByEmail (internal)", () => {
  it("returns null when no user exists", async () => {
    const t = convexTest(schema, modules);
    const user = await t.query(internal.users.getUserByEmail, {
      email: "nonexistent@example.com",
    });
    expect(user).toBeNull();
  });

  it("returns the user when found by email", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(api.users.createOrGetUser, {
      email: "findme@example.com",
    });
    const user = await t.query(internal.users.getUserByEmail, {
      email: "findme@example.com",
    });
    expect(user).toMatchObject({
      email: "findme@example.com",
      plan: "free",
    });
  });
});

describe("getUserByApiKeyHash (internal)", () => {
  it("returns null when no user has matching apiKeyHash", async () => {
    const t = convexTest(schema, modules);
    const user = await t.query(internal.users.getUserByApiKeyHash, {
      apiKeyHash: "nonexistent_hash",
    });
    expect(user).toBeNull();
  });

  it("returns the user when found by apiKeyHash", async () => {
    const t = convexTest(schema, modules);
    // Create a user and manually set apiKeyHash
    const userId = await t.mutation(api.users.createOrGetUser, {
      email: "hashed@example.com",
    });
    const testHash = "abc123def456";
    await t.run(async (ctx) => {
      await ctx.db.patch(userId, { apiKeyHash: testHash });
    });

    const user = await t.query(internal.users.getUserByApiKeyHash, {
      apiKeyHash: testHash,
    });
    expect(user).toMatchObject({
      email: "hashed@example.com",
      apiKeyHash: testHash,
    });
  });
});
