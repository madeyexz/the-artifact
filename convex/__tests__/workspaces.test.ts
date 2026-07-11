import { convexTest } from "convex-test";
import { afterEach, describe, expect, it } from "vitest";
import { api } from "../_generated/api";
import schema from "../schema";
import { modules } from "./test.setup";

function extractClaimParams(claimUrl: string) {
  const url = new URL(claimUrl);
  return {
    workspaceId: url.searchParams.get("workspaceId"),
    claimToken: url.searchParams.get("token"),
  };
}

const MINIMAL_APP_SPEC = {
  routes: {
    "/": {
      page: {
        root: "h",
        elements: {
          h: { type: "Heading", props: { level: 1, children: "Hello" }, children: [] },
        },
      },
    },
  },
};

afterEach(() => {
  delete process.env.ANONYMOUS_KEY_CREATION_ENABLED;
});

describe("workspace bootstrap flow", () => {
  it("lets operators disable anonymous permanent key creation", async () => {
    process.env.ANONYMOUS_KEY_CREATION_ENABLED = "false";
    const t = convexTest(schema, modules);

    const response = await t.fetch("/v1/keys", { method: "POST" });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: "Anonymous key creation is disabled",
    });
  });

  it("creates a no-login personal key that can publish immediately", async () => {
    const t = convexTest(schema, modules);

    const createResponse = await t.fetch("/v1/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "solo-deploy" }),
    });
    expect(createResponse.status).toBe(201);

    const created = await createResponse.json();
    expect(created.workspaceId).toBeTypeOf("string");
    expect(created.apiKey).toMatch(/^artifact_/);
    expect(created.workspaceStatus).toBe("active");
    expect(created.plan).toBe("free");
    expect(created.claimUrl).toContain("/claim?");

    const whoamiResponse = await t.fetch("/v1/whoami", {
      method: "GET",
      headers: { Authorization: `Bearer ${created.apiKey}` },
    });
    expect(whoamiResponse.status).toBe(200);
    const whoami = await whoamiResponse.json();
    expect(whoami).toMatchObject({
      workspaceId: created.workspaceId,
      workspaceStatus: "active",
      plan: "free",
      keyType: "workspace",
    });
    expect(whoami.allowedOps).toContain("artifacts:create");
    expect(whoami.allowedOps).toContain("apps:create");
    expect(whoami.allowedOps).toContain("datasets:create");

    const publishResponse = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${created.apiKey}`,
        "Content-Type": "text/html",
      },
      body: "<html><body><h1>Hello</h1></body></html>",
    });
    expect(publishResponse.status).toBe(201);
    const published = await publishResponse.json();
    expect(published.url).toContain("/a/");

    const appResponse = await t.fetch("/v1/apps", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${created.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(MINIMAL_APP_SPEC),
    });
    expect(appResponse.status).toBe(201);
    const app = await appResponse.json();
    expect(app.url).toContain("/app/");
  });

  it("claims a no-login personal workspace and attaches existing resources", async () => {
    const t = convexTest(schema, modules);

    const createResponse = await t.fetch("/v1/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "claim-personal" }),
    });
    const created = await createResponse.json();

    const publishResponse = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${created.apiKey}`,
        "Content-Type": "text/html",
      },
      body: "<html><body><h1>Before claim</h1></body></html>",
    });
    expect(publishResponse.status).toBe(201);
    const artifact = await publishResponse.json();

    const appResponse = await t.fetch("/v1/apps", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${created.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(MINIMAL_APP_SPEC),
    });
    expect(appResponse.status).toBe(201);
    const app = await appResponse.json();

    const userId = await t.run(async (ctx) => {
      return await ctx.db.insert("users", {
        email: "claim-personal@example.com",
      });
    });
    const asUser = t.withIdentity({
      issuer: "https://github.com/login/oauth",
      subject: `${userId}|session_123`,
      tokenIdentifier: "https://github.com/login/oauth|claim-personal",
      email: "claim-personal@example.com",
      name: "Claim Personal",
    });
    await asUser.mutation(api.users.ensureCurrentUser, {});

    const claimParams = extractClaimParams(created.claimUrl);
    const claimResult = await asUser.mutation(api.workspaces.claimWorkspace, {
      workspaceId: claimParams.workspaceId!,
      claimToken: claimParams.claimToken!,
    });
    expect(claimResult).toMatchObject({
      workspaceId: created.workspaceId,
      workspaceStatus: "active",
      plan: "free",
    });

    const claimedState = await t.run(async (ctx) => {
      const user = await ctx.db.get(userId);
      const workspace = await ctx.db
        .query("workspaces")
        .withIndex("by_workspaceId", (q) => q.eq("workspaceId", created.workspaceId))
        .unique();
      const claimedArtifact = await ctx.db
        .query("artifacts")
        .withIndex("by_artifactId", (q) => q.eq("artifactId", artifact.id))
        .unique();
      const claimedApp = await ctx.db
        .query("apps")
        .withIndex("by_appId", (q) => q.eq("appId", app.id))
        .unique();
      return {
        defaultWorkspaceId: user?.defaultWorkspaceId,
        workspaceId: workspace?._id,
        workspaceOwnerId: workspace?.ownerUserId,
        artifactOwnerId: claimedArtifact?.ownerId,
        appOwnerId: claimedApp?.ownerId,
      };
    });
    expect(claimedState.defaultWorkspaceId).toBe(claimedState.workspaceId);
    expect(claimedState.workspaceOwnerId).toBe(userId);
    expect(claimedState.artifactOwnerId).toBe(userId);
    expect(claimedState.appOwnerId).toBe(userId);
  });

  it("applies free workspace quota to no-login personal keys", async () => {
    const t = convexTest(schema, modules);

    const createResponse = await t.fetch("/v1/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "quota-check" }),
    });
    const created = await createResponse.json();

    for (const index of [1, 2, 3]) {
      const response = await t.fetch("/v1/artifacts", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${created.apiKey}`,
          "Content-Type": "text/html",
        },
        body: `<html><body><h1>${index}</h1></body></html>`,
      });
      expect(response.status).toBe(201);
    }

    const limited = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${created.apiKey}`,
        "Content-Type": "text/html",
      },
      body: "<html><body><h1>4</h1></body></html>",
    });
    expect(limited.status).toBe(402);
  });

  it("creates an unclaimed workspace key, exposes whoami/usage, and blocks apps", async () => {
    const t = convexTest(schema, modules);

    const createResponse = await t.fetch("/v1/workspaces", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "demo-project" }),
    });
    expect(createResponse.status).toBe(201);

    const created = await createResponse.json();
    expect(created.workspaceId).toBeTypeOf("string");
    expect(created.apiKey).toMatch(/^artifact_/);
    expect(created.workspaceStatus).toBe("unclaimed");

    const whoamiResponse = await t.fetch("/v1/whoami", {
      method: "GET",
      headers: { Authorization: `Bearer ${created.apiKey}` },
    });
    expect(whoamiResponse.status).toBe(200);
    const whoami = await whoamiResponse.json();
    expect(whoami).toMatchObject({
      workspaceId: created.workspaceId,
      workspaceStatus: "unclaimed",
      plan: "sandbox",
    });
    expect(whoami.allowedOps).not.toContain("apps:create");
    expect(whoami.allowedOps).not.toContain("csv-files:create");

    const usageResponse = await t.fetch("/v1/usage", {
      method: "GET",
      headers: { Authorization: `Bearer ${created.apiKey}` },
    });
    expect(usageResponse.status).toBe(200);
    const usage = await usageResponse.json();
    expect(usage.counts).toMatchObject({
      activeArtifacts: 0,
      activeApps: 0,
      activeImages: 0,
      activeCsvFiles: 0,
    });
    expect(usage.limits.activeArtifactsAndAppsLimit).toBe(3);

    const appResponse = await t.fetch("/v1/apps", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${created.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ routes: {} }),
    });
    expect(appResponse.status).toBe(403);
    expect(await appResponse.json()).toEqual({
      error: "Claim required before using app endpoints",
    });
  });

  it("claims a workspace without rotating the key and unlocks app endpoints", async () => {
    const t = convexTest(schema, modules);

    const createResponse = await t.fetch("/v1/workspaces", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "claim-me" }),
    });
    const created = await createResponse.json();
    const claimParams = extractClaimParams(created.claimUrl);
    expect(claimParams.workspaceId).toBe(created.workspaceId);
    expect(claimParams.claimToken).toBeTruthy();

    const userId = await t.run(async (ctx) => {
      return await ctx.db.insert("users", {
        email: "octocat@example.com",
      });
    });
    const asUser = t.withIdentity({
      issuer: "https://github.com/login/oauth",
      subject: `${userId}|session_123`,
      tokenIdentifier: "https://github.com/login/oauth|octocat",
      email: "octocat@example.com",
      name: "The Octocat",
    });

    await asUser.mutation(api.users.ensureCurrentUser, {});
    const claimResult = await asUser.mutation(api.workspaces.claimWorkspace, {
      workspaceId: claimParams.workspaceId!,
      claimToken: claimParams.claimToken!,
    });
    expect(claimResult).toMatchObject({
      workspaceId: created.workspaceId,
      workspaceStatus: "active",
      plan: "free",
    });

    const whoamiResponse = await t.fetch("/v1/whoami", {
      method: "GET",
      headers: { Authorization: `Bearer ${created.apiKey}` },
    });
    expect(whoamiResponse.status).toBe(200);
    const whoami = await whoamiResponse.json();
    expect(whoami.workspaceStatus).toBe("active");
    expect(whoami.allowedOps).toContain("apps:create");
    expect(whoami.allowedOps).toContain("csv-files:create");

    const appsResponse = await t.fetch("/v1/apps", {
      method: "GET",
      headers: { Authorization: `Bearer ${created.apiKey}` },
    });
    expect(appsResponse.status).toBe(200);
  });

  it("does not replay API key secrets when an idempotency key is reused", async () => {
    const t = convexTest(schema, modules);
    const headers = {
      "Content-Type": "application/json",
      "Idempotency-Key": "idem-123",
    };

    const first = await t.fetch("/v1/workspaces", {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "stable" }),
    });
    const second = await t.fetch("/v1/workspaces", {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "stable" }),
    });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    const firstBody = await first.json();
    const secondBody = await second.json();
    expect(second.headers.get("X-Idempotent-Replay")).toBeNull();
    expect(secondBody.workspaceId).not.toBe(firstBody.workspaceId);
    expect(secondBody.apiKey).not.toBe(firstBody.apiKey);

    const personalFirst = await t.fetch("/v1/keys", {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "stable" }),
    });
    const personalSecond = await t.fetch("/v1/keys", {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "stable" }),
    });
    expect(personalFirst.status).toBe(201);
    expect(personalSecond.status).toBe(201);
    const personalFirstBody = await personalFirst.json();
    const personalSecondBody = await personalSecond.json();
    expect(personalSecond.headers.get("X-Idempotent-Replay")).toBeNull();
    expect(personalSecondBody.workspaceId).not.toBe(personalFirstBody.workspaceId);
    expect(personalSecondBody.apiKey).not.toBe(personalFirstBody.apiKey);
  });
});
