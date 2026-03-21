import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { modules } from "./test.setup";

describe("ensureCurrentUser", () => {
  it("creates a new app user for the authenticated identity", async () => {
    const t = convexTest(schema, modules);
    const asUser = t.withIdentity({
      tokenIdentifier: "https://github.com/login/oauth|octocat",
      email: "octocat@example.com",
      name: "The Octocat",
      subject: "octocat",
      issuer: "https://github.com/login/oauth",
    });

    const user = await asUser.mutation(api.users.ensureCurrentUser, {});

    expect(user).toMatchObject({
      tokenIdentifier: "https://github.com/login/oauth|octocat",
      email: "octocat@example.com",
      plan: "free",
    });
  });

  it("reuses the existing user for the same tokenIdentifier", async () => {
    const t = convexTest(schema, modules);
    const asUser = t.withIdentity({
      tokenIdentifier: "https://github.com/login/oauth|octocat",
      email: "octocat@example.com",
      name: "The Octocat",
      subject: "octocat",
      issuer: "https://github.com/login/oauth",
    });

    const first = await asUser.mutation(api.users.ensureCurrentUser, {});
    const second = await asUser.mutation(api.users.ensureCurrentUser, {});

    expect(first?._id).toBe(second?._id);
  });

  it("throws for unauthenticated callers", async () => {
    const t = convexTest(schema, modules);

    await expect(t.mutation(api.users.ensureCurrentUser, {})).rejects.toThrow();
  });
});

describe("internal user queries", () => {
  it("returns the user when found by tokenIdentifier", async () => {
    const t = convexTest(schema, modules);
    const asUser = t.withIdentity({
      tokenIdentifier: "https://github.com/login/oauth|octocat",
      email: "octocat@example.com",
      name: "The Octocat",
      subject: "octocat",
      issuer: "https://github.com/login/oauth",
    });

    await asUser.mutation(api.users.ensureCurrentUser, {});

    const user = await t.query(internal.users.getUserByTokenIdentifier, {
      tokenIdentifier: "https://github.com/login/oauth|octocat",
    });

    expect(user).toMatchObject({
      email: "octocat@example.com",
      plan: "free",
    });
  });

  it("returns the user when found by apiKeyHash", async () => {
    const t = convexTest(schema, modules);
    const userId = await t.run(async (ctx) => {
      return await ctx.db.insert("users", {
        tokenIdentifier: "https://github.com/login/oauth|octocat",
        email: "octocat@example.com",
        plan: "free",
        apiKeyHash: "hash_123",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    const user = await t.query(internal.users.getUserByApiKeyHash, {
      apiKeyHash: "hash_123",
    });

    expect(user?._id).toBe(userId);
    expect(user?.email).toBe("octocat@example.com");
  });
});
