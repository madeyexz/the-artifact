import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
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

describe("workspace bootstrap flow", () => {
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

  it("replays POST /v1/workspaces when the same idempotency key is reused", async () => {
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
    expect(second.headers.get("X-Idempotent-Replay")).toBe("true");
    expect(secondBody).toEqual(firstBody);

    const conflict = await t.fetch("/v1/workspaces", {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "different" }),
    });
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toEqual({
      error: "Idempotency key reused with different request payload",
    });
  });
});
