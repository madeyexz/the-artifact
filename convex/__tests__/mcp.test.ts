import { convexTest } from "convex-test";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import schema from "../schema";
import { modules } from "./test.setup";
import { hashToken } from "../_lib/mcpTokenUtils";
import type { Id } from "../_generated/dataModel";

const SITE_URL = "https://test-deployment.convex.site";
const AUDIENCE = `${SITE_URL}/mcp`;
const TEST_TOKEN = "mcp_tok_" + "a".repeat(64);

beforeEach(() => {
  process.env.CONVEX_SITE_URL = SITE_URL;
});
afterEach(() => {
  delete process.env.CONVEX_SITE_URL;
});

/**
 * Seed a minimally viable user + workspace + MCP token so POST /mcp can be
 * exercised end-to-end. Returns ids + the plaintext bearer token.
 */
async function seedWorkspaceAndToken(
  t: ReturnType<typeof convexTest>,
  opts?: {
    plan?: "sandbox" | "free" | "pro";
    status?: "unclaimed" | "active";
    token?: string;
    audience?: string;
  },
) {
  const plan = opts?.plan ?? "free";
  const status = opts?.status ?? "active";
  const tokenPlain = opts?.token ?? TEST_TOKEN;
  const audience = opts?.audience ?? AUDIENCE;
  const tokenHash = await hashToken(tokenPlain);

  const { userId, workspaceId, tokenId } = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      email: "mcp@test.example",
      plan: plan === "sandbox" ? "free" : plan,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    const workspaceId = await ctx.db.insert("workspaces", {
      workspaceId: "ws_test",
      status,
      ownerUserId: userId,
      plan,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    await ctx.db.patch(userId, { defaultWorkspaceId: workspaceId });
    const tokenId = await ctx.db.insert("mcpTokens", {
      tokenHash,
      userId,
      workspaceId,
      clientId: "mcp_client_test",
      scopes: ["artifacts:rw"],
      audience,
      createdAt: Date.now(),
      expiresAt: Date.now() + 90 * 24 * 60 * 60 * 1000,
    });
    return { userId, workspaceId, tokenId };
  });

  return {
    userId: userId as Id<"users">,
    workspaceId: workspaceId as Id<"workspaces">,
    tokenId: tokenId as Id<"mcpTokens">,
    tokenPlain,
  };
}

async function mcpFetch(
  t: ReturnType<typeof convexTest>,
  body: unknown,
  authHeader?: string,
) {
  return t.fetch("/mcp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(authHeader ? { Authorization: authHeader } : {}),
    },
    body: JSON.stringify(body),
  });
}

describe("MCP transport", () => {
  describe("auth", () => {
    it("returns 401 with WWW-Authenticate when no Authorization header", async () => {
      const t = convexTest(schema, modules);
      const res = await mcpFetch(t, {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
      });
      expect(res.status).toBe(401);
      expect(res.headers.get("WWW-Authenticate")).toMatch(
        /Bearer resource_metadata=/,
      );
    });

    it("returns 401 on malformed Authorization header", async () => {
      const t = convexTest(schema, modules);
      const res = await mcpFetch(
        t,
        { jsonrpc: "2.0", id: 1, method: "initialize" },
        "NotBearer x",
      );
      expect(res.status).toBe(401);
    });

    it("returns 401 on unknown token", async () => {
      const t = convexTest(schema, modules);
      const res = await mcpFetch(
        t,
        { jsonrpc: "2.0", id: 1, method: "initialize" },
        "Bearer mcp_tok_unknown",
      );
      expect(res.status).toBe(401);
    });

    it("returns 401 on expired token", async () => {
      const t = convexTest(schema, modules);
      const tokenPlain = "mcp_tok_" + "b".repeat(64);
      const tokenHash = await hashToken(tokenPlain);
      await t.run(async (ctx) => {
        const userId = await ctx.db.insert("users", {
          plan: "free",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        const workspaceId = await ctx.db.insert("workspaces", {
          workspaceId: "ws_x",
          status: "active",
          ownerUserId: userId,
          plan: "free",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        await ctx.db.insert("mcpTokens", {
          tokenHash,
          userId,
          workspaceId,
          clientId: "mcp_client_test",
          scopes: ["artifacts:rw"],
          audience: AUDIENCE,
          createdAt: Date.now() - 2000,
          expiresAt: Date.now() - 1000,
        });
      });
      const res = await mcpFetch(
        t,
        { jsonrpc: "2.0", id: 1, method: "initialize" },
        `Bearer ${tokenPlain}`,
      );
      expect(res.status).toBe(401);
    });

    it("returns 401 on revoked token", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain, tokenId } = await seedWorkspaceAndToken(t);
      await t.run(async (ctx) => {
        await ctx.db.patch(tokenId, { revokedAt: Date.now() });
      });
      const res = await mcpFetch(
        t,
        { jsonrpc: "2.0", id: 1, method: "initialize" },
        `Bearer ${tokenPlain}`,
      );
      expect(res.status).toBe(401);
    });

    it("returns 401 when token audience does not match the request URL", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain } = await seedWorkspaceAndToken(t, {
        audience: "https://other-service.example/mcp",
      });
      const res = await mcpFetch(
        t,
        { jsonrpc: "2.0", id: 1, method: "initialize" },
        `Bearer ${tokenPlain}`,
      );
      expect(res.status).toBe(401);
    });
  });

  describe("JSON-RPC dispatch", () => {
    it("initialize returns protocol version, serverInfo, capabilities, Mcp-Session-Id, and rich instructions", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain } = await seedWorkspaceAndToken(t);
      const res = await mcpFetch(
        t,
        { jsonrpc: "2.0", id: 1, method: "initialize" },
        `Bearer ${tokenPlain}`,
      );
      expect(res.status).toBe(200);
      const sessionId = res.headers.get("Mcp-Session-Id");
      expect(sessionId).toBeTruthy();
      const body = (await res.json()) as {
        result: {
          protocolVersion: string;
          capabilities: {
            tools: { listChanged: boolean };
            resources: { listChanged: boolean; subscribe: boolean };
          };
          serverInfo: { name: string; version: string };
          instructions: string;
        };
      };
      expect(body.result.protocolVersion).toBe("2025-11-25");
      expect(body.result.serverInfo.name).toBe("the-artifact");
      expect(body.result.capabilities.tools).toBeDefined();
      expect(body.result.capabilities.resources).toBeDefined();
      // Guide pointers should be reachable from the condensed instructions.
      expect(body.result.instructions).toMatch(/publish_page/);
      expect(body.result.instructions).toMatch(/get_guide/);
      expect(body.result.instructions.length).toBeGreaterThan(500);
    });

    it("tools/list returns all v0 tools with schemas", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain } = await seedWorkspaceAndToken(t);
      const res = await mcpFetch(
        t,
        { jsonrpc: "2.0", id: 2, method: "tools/list" },
        `Bearer ${tokenPlain}`,
      );
      const body = (await res.json()) as {
        result: {
          tools: Array<{
            name: string;
            description: string;
            inputSchema: Record<string, unknown>;
          }>;
        };
      };
      const names = body.result.tools.map((t) => t.name).sort();
      expect(names).toEqual([
        "delete_page",
        "get_guide",
        "get_page",
        "list_pages",
        "publish_json_page",
        "publish_page",
        "update_json_page",
        "update_page",
      ]);
    });

    it("ping returns empty object", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain } = await seedWorkspaceAndToken(t);
      const res = await mcpFetch(
        t,
        { jsonrpc: "2.0", id: 3, method: "ping" },
        `Bearer ${tokenPlain}`,
      );
      const body = (await res.json()) as { result: unknown };
      expect(body.result).toEqual({});
    });

    it("notifications/initialized returns 202 with no body", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain } = await seedWorkspaceAndToken(t);
      const res = await mcpFetch(
        t,
        { jsonrpc: "2.0", method: "notifications/initialized" },
        `Bearer ${tokenPlain}`,
      );
      expect(res.status).toBe(202);
    });

    it("unknown method returns METHOD_NOT_FOUND (-32601)", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain } = await seedWorkspaceAndToken(t);
      const res = await mcpFetch(
        t,
        { jsonrpc: "2.0", id: 4, method: "does/not/exist" },
        `Bearer ${tokenPlain}`,
      );
      const body = (await res.json()) as { error: { code: number } };
      expect(body.error.code).toBe(-32601);
    });

    it("invalid JSON body returns PARSE_ERROR (-32700)", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain } = await seedWorkspaceAndToken(t);
      const res = await t.fetch("/mcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenPlain}`,
        },
        body: "{not json",
      });
      const body = (await res.json()) as { error: { code: number } };
      expect(body.error.code).toBe(-32700);
    });

    it("missing jsonrpc field returns INVALID_REQUEST (-32600)", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain } = await seedWorkspaceAndToken(t);
      const res = await mcpFetch(
        t,
        { id: 5, method: "initialize" },
        `Bearer ${tokenPlain}`,
      );
      const body = (await res.json()) as { error: { code: number } };
      expect(body.error.code).toBe(-32600);
    });

    it("batch request returns an array of responses, omitting notifications", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain } = await seedWorkspaceAndToken(t);
      const res = await mcpFetch(
        t,
        [
          { jsonrpc: "2.0", id: "a", method: "ping" },
          { jsonrpc: "2.0", method: "notifications/initialized" },
          { jsonrpc: "2.0", id: "b", method: "tools/list" },
        ],
        `Bearer ${tokenPlain}`,
      );
      const body = (await res.json()) as Array<{ id: string }>;
      expect(Array.isArray(body)).toBe(true);
      expect(body).toHaveLength(2);
      expect(body.map((r) => r.id).sort()).toEqual(["a", "b"]);
    });
  });

  describe("tools/call", () => {
    it("publish_page creates an artifact and returns a URL", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain, workspaceId } = await seedWorkspaceAndToken(t, {
        plan: "pro",
      });

      const res = await mcpFetch(
        t,
        {
          jsonrpc: "2.0",
          id: 10,
          method: "tools/call",
          params: {
            name: "publish_page",
            arguments: {
              html: "<html><body><h1>Hello MCP</h1></body></html>",
              title: "Hello",
            },
          },
        },
        `Bearer ${tokenPlain}`,
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        result: {
          content: Array<{ type: string; text: string }>;
          structuredContent: { pageId: string; url: string };
          isError?: boolean;
        };
      };
      expect(body.result.isError).toBeUndefined();
      expect(body.result.structuredContent.pageId).toMatch(/.+/);
      expect(body.result.structuredContent.url).toMatch(
        /^https:\/\/test-deployment\.convex\.site\/a\//,
      );

      // Artifact row was created and bound to the right workspace.
      const rows = await t.run(async (ctx) => {
        return await ctx.db
          .query("artifacts")
          .withIndex("by_workspaceId", (q) =>
            q.eq("workspaceId", workspaceId),
          )
          .collect();
      });
      expect(rows).toHaveLength(1);
      expect(rows[0].title).toBe("Hello");
    });

    it("publish_page returns isError:true + friendly text on free-tier quota", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain, userId } = await seedWorkspaceAndToken(t, {
        plan: "free",
      });
      // Pre-seed 3 artifacts to hit the free-tier limit.
      await t.run(async (ctx) => {
        for (let i = 0; i < 3; i++) {
          const storageId = await ctx.storage.store(
            new Blob([`<p>${i}</p>`], { type: "text/html" }),
          );
          await ctx.db.insert("artifacts", {
            artifactId: `seed_${i}`,
            ownerId: userId,
            storageId,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            viewCount: 0,
          });
        }
      });

      const res = await mcpFetch(
        t,
        {
          jsonrpc: "2.0",
          id: 11,
          method: "tools/call",
          params: {
            name: "publish_page",
            arguments: { html: "<p>hi</p>" },
          },
        },
        `Bearer ${tokenPlain}`,
      );
      const body = (await res.json()) as {
        result: { isError: boolean; content: Array<{ text: string }> };
      };
      expect(body.result.isError).toBe(true);
      expect(body.result.content[0].text).toMatch(/Free-tier limit/i);
    });

    it("get_page returns html for a page in the auth'd workspace", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain, workspaceId } = await seedWorkspaceAndToken(t);

      const artifactId = "seeded_page_123";
      const html = "<html><body><h1>seeded</h1></body></html>";
      await t.run(async (ctx) => {
        const storageId = await ctx.storage.store(
          new Blob([html], { type: "text/html" }),
        );
        await ctx.db.insert("artifacts", {
          artifactId,
          workspaceId,
          storageId,
          title: "Seeded",
          byteSize: html.length,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          viewCount: 0,
        });
      });

      const res = await mcpFetch(
        t,
        {
          jsonrpc: "2.0",
          id: 12,
          method: "tools/call",
          params: {
            name: "get_page",
            arguments: { pageId: artifactId },
          },
        },
        `Bearer ${tokenPlain}`,
      );
      const body = (await res.json()) as {
        result: { structuredContent: { html: string; pageId: string } };
      };
      expect(body.result.structuredContent.pageId).toBe(artifactId);
      expect(body.result.structuredContent.html).toBe(html);
    });

    it("get_page refuses a page from a different workspace", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain } = await seedWorkspaceAndToken(t);

      // Insert an artifact in a *different* workspace.
      const otherArtifactId = "other_workspace_page";
      await t.run(async (ctx) => {
        const otherWorkspaceId = await ctx.db.insert("workspaces", {
          workspaceId: "ws_other",
          status: "active",
          plan: "free",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        const storageId = await ctx.storage.store(
          new Blob(["<p>secret</p>"], { type: "text/html" }),
        );
        await ctx.db.insert("artifacts", {
          artifactId: otherArtifactId,
          workspaceId: otherWorkspaceId,
          storageId,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          viewCount: 0,
        });
      });

      const res = await mcpFetch(
        t,
        {
          jsonrpc: "2.0",
          id: 13,
          method: "tools/call",
          params: {
            name: "get_page",
            arguments: { pageId: otherArtifactId },
          },
        },
        `Bearer ${tokenPlain}`,
      );
      const body = (await res.json()) as {
        result: { isError: boolean; content: Array<{ text: string }> };
      };
      expect(body.result.isError).toBe(true);
      expect(body.result.content[0].text).toMatch(/not found/i);
    });

    it("delete_page soft-deletes and further get_page returns not found", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain, workspaceId } = await seedWorkspaceAndToken(t);

      const artifactId = "to_delete";
      await t.run(async (ctx) => {
        const storageId = await ctx.storage.store(
          new Blob(["<p>x</p>"], { type: "text/html" }),
        );
        await ctx.db.insert("artifacts", {
          artifactId,
          workspaceId,
          storageId,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          viewCount: 0,
        });
      });

      const del = await mcpFetch(
        t,
        {
          jsonrpc: "2.0",
          id: 20,
          method: "tools/call",
          params: {
            name: "delete_page",
            arguments: { pageId: artifactId },
          },
        },
        `Bearer ${tokenPlain}`,
      );
      const delBody = (await del.json()) as {
        result: { structuredContent: { deleted: boolean } };
      };
      expect(delBody.result.structuredContent.deleted).toBe(true);

      const get = await mcpFetch(
        t,
        {
          jsonrpc: "2.0",
          id: 21,
          method: "tools/call",
          params: {
            name: "get_page",
            arguments: { pageId: artifactId },
          },
        },
        `Bearer ${tokenPlain}`,
      );
      const getBody = (await get.json()) as {
        result: { isError: boolean };
      };
      expect(getBody.result.isError).toBe(true);
    });

    it("list_pages returns only this workspace's active pages", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain, workspaceId } = await seedWorkspaceAndToken(t);

      // Seed two in our workspace, one in another.
      await t.run(async (ctx) => {
        const otherWs = await ctx.db.insert("workspaces", {
          workspaceId: "ws_other_list",
          status: "active",
          plan: "free",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        for (let i = 0; i < 2; i++) {
          const s = await ctx.storage.store(
            new Blob([`<p>${i}</p>`], { type: "text/html" }),
          );
          await ctx.db.insert("artifacts", {
            artifactId: `mine_${i}`,
            workspaceId,
            storageId: s,
            title: `Mine ${i}`,
            createdAt: Date.now() + i,
            updatedAt: Date.now() + i,
            viewCount: 0,
          });
        }
        const otherStorage = await ctx.storage.store(
          new Blob(["<p>x</p>"], { type: "text/html" }),
        );
        await ctx.db.insert("artifacts", {
          artifactId: "theirs",
          workspaceId: otherWs,
          storageId: otherStorage,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          viewCount: 0,
        });
      });

      const res = await mcpFetch(
        t,
        {
          jsonrpc: "2.0",
          id: 30,
          method: "tools/call",
          params: { name: "list_pages", arguments: {} },
        },
        `Bearer ${tokenPlain}`,
      );
      const body = (await res.json()) as {
        result: {
          structuredContent: {
            pages: Array<{ pageId: string }>;
            total: number;
          };
        };
      };
      expect(body.result.structuredContent.total).toBe(2);
      const ids = body.result.structuredContent.pages
        .map((p) => p.pageId)
        .sort();
      expect(ids).toEqual(["mine_0", "mine_1"]);
    });

    it("update_page replaces stored HTML for a workspace-scoped page", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain, workspaceId } = await seedWorkspaceAndToken(t);

      const artifactId = "will_update";
      const initialStorageId = await t.run(async (ctx) => {
        const s = await ctx.storage.store(
          new Blob(["<p>old</p>"], { type: "text/html" }),
        );
        await ctx.db.insert("artifacts", {
          artifactId,
          workspaceId,
          storageId: s,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          viewCount: 0,
        });
        return s;
      });

      const res = await mcpFetch(
        t,
        {
          jsonrpc: "2.0",
          id: 40,
          method: "tools/call",
          params: {
            name: "update_page",
            arguments: {
              pageId: artifactId,
              html: "<p>new</p>",
              title: "Updated",
            },
          },
        },
        `Bearer ${tokenPlain}`,
      );
      const body = (await res.json()) as { result: { isError?: boolean } };
      expect(body.result.isError).toBeUndefined();

      const row = await t.run(async (ctx) => {
        return await ctx.db
          .query("artifacts")
          .withIndex("by_artifactId", (q) => q.eq("artifactId", artifactId))
          .unique();
      });
      expect(row?.title).toBe("Updated");
      expect(row?.storageId).not.toBe(initialStorageId);
    });

    it("tools/call with unknown tool returns METHOD_NOT_FOUND", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain } = await seedWorkspaceAndToken(t);
      const res = await mcpFetch(
        t,
        {
          jsonrpc: "2.0",
          id: 99,
          method: "tools/call",
          params: { name: "nope", arguments: {} },
        },
        `Bearer ${tokenPlain}`,
      );
      const body = (await res.json()) as { error: { code: number } };
      expect(body.error.code).toBe(-32601);
    });

    it("tools/call records an mcp_tool_invoked event", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain } = await seedWorkspaceAndToken(t, { plan: "pro" });

      await mcpFetch(
        t,
        {
          jsonrpc: "2.0",
          id: 50,
          method: "tools/call",
          params: {
            name: "publish_page",
            arguments: { html: "<p>hi</p>" },
          },
        },
        `Bearer ${tokenPlain}`,
      );

      const events = await t.run(async (ctx) => {
        return await ctx.db.query("events").collect();
      });
      const mcpEvents = events.filter((e) => e.type === "mcp_tool_invoked");
      expect(mcpEvents).toHaveLength(1);
      expect((mcpEvents[0].metadata as Record<string, unknown>).tool).toBe(
        "publish_page",
      );
    });
  });

  describe("resources", () => {
    it("resources/list returns artifact://guide", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain } = await seedWorkspaceAndToken(t);
      const res = await mcpFetch(
        t,
        { jsonrpc: "2.0", id: 60, method: "resources/list" },
        `Bearer ${tokenPlain}`,
      );
      const body = (await res.json()) as {
        result: {
          resources: Array<{ uri: string; name: string; mimeType: string }>;
        };
      };
      expect(body.result.resources).toHaveLength(1);
      expect(body.result.resources[0].uri).toBe("artifact://guide");
      expect(body.result.resources[0].mimeType).toBe("text/markdown");
    });

    it("resources/read returns the full guide text", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain } = await seedWorkspaceAndToken(t);
      const res = await mcpFetch(
        t,
        {
          jsonrpc: "2.0",
          id: 61,
          method: "resources/read",
          params: { uri: "artifact://guide" },
        },
        `Bearer ${tokenPlain}`,
      );
      const body = (await res.json()) as {
        result: {
          contents: Array<{ uri: string; mimeType: string; text: string }>;
        };
      };
      expect(body.result.contents).toHaveLength(1);
      expect(body.result.contents[0].uri).toBe("artifact://guide");
      expect(body.result.contents[0].mimeType).toBe("text/markdown");
      // Guide must be substantial and cover the critical HTML conventions.
      expect(body.result.contents[0].text.length).toBeGreaterThan(2000);
      expect(body.result.contents[0].text).toMatch(/External scripts/i);
      expect(body.result.contents[0].text).toMatch(/publish_json_page/);
    });

    it("resources/read rejects an unknown URI", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain } = await seedWorkspaceAndToken(t);
      const res = await mcpFetch(
        t,
        {
          jsonrpc: "2.0",
          id: 62,
          method: "resources/read",
          params: { uri: "mysite://doesnotexist" },
        },
        `Bearer ${tokenPlain}`,
      );
      const body = (await res.json()) as { error: { code: number } };
      expect(body.error.code).toBe(-32602);
    });
  });

  describe("tools/call get_guide + publish_json_page", () => {
    it("get_guide returns the full guide text", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain } = await seedWorkspaceAndToken(t);
      const res = await mcpFetch(
        t,
        {
          jsonrpc: "2.0",
          id: 70,
          method: "tools/call",
          params: { name: "get_guide", arguments: {} },
        },
        `Bearer ${tokenPlain}`,
      );
      const body = (await res.json()) as {
        result: { content: Array<{ text: string }>; isError?: boolean };
      };
      expect(body.result.isError).toBeUndefined();
      expect(body.result.content[0].text.length).toBeGreaterThan(2000);
      expect(body.result.content[0].text).toMatch(/publish_json_page/);
    });

    it("publish_json_page renders a spec and creates an artifact", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain, workspaceId } = await seedWorkspaceAndToken(t, {
        plan: "pro",
      });

      const spec = {
        root: "root",
        elements: {
          root: { type: "div", children: ["h", "p"] },
          h: { type: "h1", text: "Hello from JSON" },
          p: { type: "p", text: "Rendered server-side." },
        },
        meta: { title: "JSON demo" },
      };

      const res = await mcpFetch(
        t,
        {
          jsonrpc: "2.0",
          id: 71,
          method: "tools/call",
          params: {
            name: "publish_json_page",
            arguments: { spec, title: "JSON Demo" },
          },
        },
        `Bearer ${tokenPlain}`,
      );
      const body = (await res.json()) as {
        result: {
          isError?: boolean;
          structuredContent: { pageId: string; url: string };
        };
      };
      expect(body.result.isError).toBeUndefined();
      expect(body.result.structuredContent.pageId).toMatch(/.+/);
      expect(body.result.structuredContent.url).toMatch(/\/a\//);

      // Verify the artifact was created AND the stored HTML contains the
      // rendered content.
      const rows = await t.run(async (ctx) => {
        return await ctx.db
          .query("artifacts")
          .withIndex("by_workspaceId", (q) =>
            q.eq("workspaceId", workspaceId),
          )
          .collect();
      });
      expect(rows).toHaveLength(1);
      const stored = await t.run(async (ctx) => {
        const blob = await ctx.storage.get(rows[0].storageId);
        return blob ? await blob.text() : null;
      });
      expect(stored).toContain("Hello from JSON");
      expect(stored).toContain("<h1>");
    });

    it("publish_json_page returns isError on invalid spec shape", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain } = await seedWorkspaceAndToken(t, { plan: "pro" });

      const res = await mcpFetch(
        t,
        {
          jsonrpc: "2.0",
          id: 72,
          method: "tools/call",
          params: {
            name: "publish_json_page",
            arguments: { spec: { elements: {} } }, // missing root
          },
        },
        `Bearer ${tokenPlain}`,
      );
      const body = (await res.json()) as {
        result: { isError: boolean; content: Array<{ text: string }> };
      };
      expect(body.result.isError).toBe(true);
      expect(body.result.content[0].text).toMatch(/Invalid JSON render spec/);
    });

    it("update_json_page replaces stored content with a re-rendered spec", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain, workspaceId } = await seedWorkspaceAndToken(t, {
        plan: "pro",
      });

      // Seed a spec-published-style artifact manually.
      const artifactId = "json_update_target";
      const initialStorageId = await t.run(async (ctx) => {
        const s = await ctx.storage.store(
          new Blob(["<p>old body</p>"], { type: "text/html" }),
        );
        await ctx.db.insert("artifacts", {
          artifactId,
          workspaceId,
          storageId: s,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          viewCount: 0,
        });
        return s;
      });

      const res = await mcpFetch(
        t,
        {
          jsonrpc: "2.0",
          id: 74,
          method: "tools/call",
          params: {
            name: "update_json_page",
            arguments: {
              pageId: artifactId,
              spec: {
                root: "root",
                elements: {
                  root: { type: "div", children: ["h"] },
                  h: { type: "h1", text: "Updated via spec" },
                },
                meta: { title: "Updated" },
              },
              title: "Updated",
            },
          },
        },
        `Bearer ${tokenPlain}`,
      );
      const body = (await res.json()) as { result: { isError?: boolean } };
      expect(body.result.isError).toBeUndefined();

      const row = await t.run(async (ctx) => {
        return await ctx.db
          .query("artifacts")
          .withIndex("by_artifactId", (q) => q.eq("artifactId", artifactId))
          .unique();
      });
      expect(row?.storageId).not.toBe(initialStorageId);
      const stored = await t.run(async (ctx) => {
        const blob = await ctx.storage.get(row!.storageId);
        return blob ? await blob.text() : "";
      });
      expect(stored).toContain("Updated via spec");
    });

    it("update_json_page refuses a page in another workspace (isError)", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain } = await seedWorkspaceAndToken(t, { plan: "pro" });

      const otherArtifactId = "other_ws_target";
      await t.run(async (ctx) => {
        const otherWs = await ctx.db.insert("workspaces", {
          workspaceId: "ws_other_update",
          status: "active",
          plan: "free",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        const s = await ctx.storage.store(
          new Blob(["<p>x</p>"], { type: "text/html" }),
        );
        await ctx.db.insert("artifacts", {
          artifactId: otherArtifactId,
          workspaceId: otherWs,
          storageId: s,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          viewCount: 0,
        });
      });

      const res = await mcpFetch(
        t,
        {
          jsonrpc: "2.0",
          id: 75,
          method: "tools/call",
          params: {
            name: "update_json_page",
            arguments: {
              pageId: otherArtifactId,
              spec: {
                root: "r",
                elements: { r: { type: "div", text: "should fail" } },
              },
            },
          },
        },
        `Bearer ${tokenPlain}`,
      );
      const body = (await res.json()) as {
        result: { isError: boolean; content: Array<{ text: string }> };
      };
      expect(body.result.isError).toBe(true);
      expect(body.result.content[0].text).toMatch(/not found/i);
    });

    it("publish_json_page rejects event handlers in props (isError with reason)", async () => {
      const t = convexTest(schema, modules);
      const { tokenPlain } = await seedWorkspaceAndToken(t, { plan: "pro" });

      const res = await mcpFetch(
        t,
        {
          jsonrpc: "2.0",
          id: 73,
          method: "tools/call",
          params: {
            name: "publish_json_page",
            arguments: {
              spec: {
                root: "b",
                elements: {
                  b: {
                    type: "button",
                    props: { onclick: "alert('xss')" },
                    text: "Click",
                  },
                },
              },
            },
          },
        },
        `Bearer ${tokenPlain}`,
      );
      const body = (await res.json()) as {
        result: { isError: boolean; content: Array<{ text: string }> };
      };
      expect(body.result.isError).toBe(true);
      expect(body.result.content[0].text).toMatch(/Disallowed attribute/i);
    });
  });

  describe("GET /mcp", () => {
    it("returns 405 with Allow: POST, OPTIONS", async () => {
      const t = convexTest(schema, modules);
      const res = await t.fetch("/mcp", { method: "GET" });
      expect(res.status).toBe(405);
      expect(res.headers.get("Allow")).toBe("POST, OPTIONS");
    });
  });

  describe("OPTIONS /mcp", () => {
    it("returns 204 with CORS headers", async () => {
      const t = convexTest(schema, modules);
      const res = await t.fetch("/mcp", { method: "OPTIONS" });
      expect(res.status).toBe(204);
      expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    });
  });
});
