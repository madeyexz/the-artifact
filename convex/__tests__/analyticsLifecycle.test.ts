import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api, internal } from "../_generated/api";
import schema from "../schema";
import { modules } from "./test.setup";

function githubIdentity(userId: string) {
  return {
    issuer: "https://github.com/login/oauth",
    subject: `${userId}|session_123`,
    tokenIdentifier: "https://github.com/login/oauth|github-user-123",
    email: "octocat@example.com",
    name: "The Octocat",
  };
}

describe("analytics lifecycle events", () => {
  it("emits signup_verified the first time the dashboard user is ensured", async () => {
    const t = convexTest(schema, modules);
    const userId = await t.run(async (ctx) => {
      return await ctx.db.insert("users", {
        email: "octocat@example.com",
      });
    });

    const asUser = t.withIdentity(githubIdentity(String(userId)));
    await asUser.mutation(api.users.ensureCurrentUser, {});
    await asUser.mutation(api.users.ensureCurrentUser, {});

    const events = await t.run(async (ctx) => ctx.db.query("events").collect());
    expect(events.filter((event) => event.type === "signup_verified")).toHaveLength(1);
  });

  it("emits api key lifecycle events from the dashboard mutations", async () => {
    const t = convexTest(schema, modules);
    const userId = await t.run(async (ctx) => {
      return await ctx.db.insert("users", {
        email: "octocat@example.com",
      });
    });

    const asUser = t.withIdentity(githubIdentity(String(userId)));
    await asUser.mutation(api.apiKeys.generate, {});
    await asUser.mutation(api.apiKeys.regenerate, {});

    const events = await t.run(async (ctx) => ctx.db.query("events").collect());
    expect(events.some((event) => event.type === "api_key_issued")).toBe(true);
    expect(events.some((event) => event.type === "api_key_regenerated")).toBe(
      true,
    );
  });

  it("emits abuse_report_submitted when an abuse report is created", async () => {
    const t = convexTest(schema, modules);

    await t.mutation(internal.abuse.createAbuseReport, {
      artifactId: "art_test",
      reporterEmail: "person@example.com",
      reason: "malware",
    });

    const events = await t.run(async (ctx) => ctx.db.query("events").collect());
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe("abuse_report_submitted");
  });
});
