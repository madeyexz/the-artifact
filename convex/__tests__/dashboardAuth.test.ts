import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import schema from "../schema";
import { modules } from "./test.setup";
import { api } from "../_generated/api";

describe("dashboard auth with Convex identity", () => {
  it("returns null profile for unauthenticated callers", async () => {
    const t = convexTest(schema, modules);

    const result = await t.query(
      api.dashboard.getUserProfile as any,
      {} as any,
    );

    expect(result).toBeNull();
  });

  it("returns the authenticated GitHub user's profile without a session token arg", async () => {
    const t = convexTest(schema, modules);
    const userId = await t.run(async (ctx) => {
      return await ctx.db.insert("users", {
        email: "octocat@example.com",
        name: "The Octocat",
      });
    });
    const asGitHubUser = t.withIdentity({
      issuer: "https://github.com/login/oauth",
      subject: `${userId}|session_123`,
      tokenIdentifier:
        "https://github.com/login/oauth|github-oauth-user-123",
      email: "octocat@example.com",
      name: "The Octocat",
    });

    const result = await asGitHubUser.query(
      api.dashboard.getUserProfile as any,
      {} as any,
    );

    expect(result).toMatchObject({
      email: "octocat@example.com",
      isVerified: true,
      hasApiKey: false,
      plan: "free",
    });
  });
});
