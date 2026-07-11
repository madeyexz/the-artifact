import { convexTest } from "convex-test";
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
} from "vitest";
import schema from "../schema";
import { modules } from "./test.setup";
import { api } from "../_generated/api";
import {
  base64UrlEncode,
  hashToken,
} from "../_lib/mcpTokenUtils";

const SITE_URL = "https://test-deployment.convex.site";
const APP_URL = "https://artifact.ianhsiao.me";
const AUDIENCE = `${SITE_URL}/mcp`;

beforeEach(() => {
  process.env.CONVEX_SITE_URL = SITE_URL;
  process.env.SITE_URL = APP_URL;
});
afterEach(() => {
  delete process.env.CONVEX_SITE_URL;
  delete process.env.SITE_URL;
});

/** Build a PKCE verifier + S256 challenge suitable for tests. */
async function pkcePair(): Promise<{ verifier: string; challenge: string }> {
  // 64 ASCII chars of the RFC 7636 allowed alphabet.
  const verifier = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._~".slice(0, 64);
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  const challenge = base64UrlEncode(new Uint8Array(hash));
  return { verifier, challenge };
}

/**
 * Seed a user with a default workspace and a signed-in identity for the
 * createAuthorizationCode mutation to accept.
 */
async function seedUserWithWorkspace(
  t: ReturnType<typeof convexTest>,
) {
  const userId = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      email: "authz@test.example",
      plan: "free",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    const workspaceId = await ctx.db.insert("workspaces", {
      workspaceId: "ws_test",
      status: "active",
      ownerUserId: userId,
      plan: "free",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    await ctx.db.patch(userId, { defaultWorkspaceId: workspaceId });
    return userId;
  });
  const asUser = t.withIdentity({
    tokenIdentifier: "https://accounts.google.com/|authz",
    email: "authz@test.example",
    subject: `${userId}|session_x`,
    issuer: "https://accounts.google.com/",
  });
  return { userId, asUser };
}

async function registerClient(
  t: ReturnType<typeof convexTest>,
  redirectUris: string[] = ["https://claude.ai/oauth/callback"],
) {
  const res = await t.fetch("/oauth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "Claude Test",
      redirect_uris: redirectUris,
      token_endpoint_auth_method: "none",
    }),
  });
  const body = (await res.json()) as { client_id: string };
  return body.client_id;
}

// ---------------------------------------------------------------------------
// Metadata
// ---------------------------------------------------------------------------

describe("OAuth metadata", () => {
  it("protected-resource metadata points at the MCP resource + auth server", async () => {
    const t = convexTest(schema, modules);
    const res = await t.fetch("/.well-known/oauth-protected-resource", {
      method: "GET",
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      resource: string;
      authorization_servers: string[];
      scopes_supported: string[];
    };
    expect(body.resource).toBe(`${SITE_URL}/mcp`);
    expect(body.authorization_servers).toEqual([SITE_URL]);
    expect(body.scopes_supported).toContain("artifacts:rw");
  });

  it("authorization-server metadata advertises S256 PKCE + public clients", async () => {
    const t = convexTest(schema, modules);
    const res = await t.fetch("/.well-known/oauth-authorization-server", {
      method: "GET",
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      issuer: string;
      authorization_endpoint: string;
      token_endpoint: string;
      registration_endpoint: string;
      code_challenge_methods_supported: string[];
      token_endpoint_auth_methods_supported: string[];
    };
    expect(body.issuer).toBe(SITE_URL);
    expect(body.authorization_endpoint).toBe(`${APP_URL}/oauth/authorize`);
    expect(body.token_endpoint).toBe(`${SITE_URL}/oauth/token`);
    expect(body.registration_endpoint).toBe(`${SITE_URL}/oauth/register`);
    expect(body.code_challenge_methods_supported).toEqual(["S256"]);
    expect(body.token_endpoint_auth_methods_supported).toEqual(["none"]);
  });
});

// ---------------------------------------------------------------------------
// Dynamic Client Registration
// ---------------------------------------------------------------------------

describe("POST /oauth/register", () => {
  it("happy path: mints a client_id for HTTPS redirect_uri", async () => {
    const t = convexTest(schema, modules);
    const res = await t.fetch("/oauth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Claude",
        redirect_uris: ["https://claude.ai/oauth/callback"],
        token_endpoint_auth_method: "none",
      }),
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { client_id: string; redirect_uris: string[] };
    expect(body.client_id).toMatch(/^mcp_client_[0-9a-f]{32}$/);
    expect(body.redirect_uris).toEqual(["https://claude.ai/oauth/callback"]);
  });

  it("accepts loopback HTTP for local development", async () => {
    const t = convexTest(schema, modules);
    const res = await t.fetch("/oauth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        redirect_uris: ["http://localhost:3000/cb"],
      }),
    });
    expect(res.status).toBe(201);
  });

  it("rejects plain HTTP on non-loopback hosts", async () => {
    const t = convexTest(schema, modules);
    const res = await t.fetch("/oauth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        redirect_uris: ["http://evil.example.com/cb"],
      }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("invalid_redirect_uri");
  });

  it("rejects missing redirect_uris", async () => {
    const t = convexTest(schema, modules);
    const res = await t.fetch("/oauth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });

  it("rejects confidential clients (auth_method other than 'none')", async () => {
    const t = convexTest(schema, modules);
    const res = await t.fetch("/oauth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        redirect_uris: ["https://claude.ai/oauth/callback"],
        token_endpoint_auth_method: "client_secret_basic",
      }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("invalid_client_metadata");
  });

  it("rejects malformed JSON body", async () => {
    const t = convexTest(schema, modules);
    const res = await t.fetch("/oauth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "not json",
    });
    expect(res.status).toBe(400);
  });

  it("rate limits repeated client registrations by IP", async () => {
    const t = convexTest(schema, modules);
    const request = () =>
      t.fetch("/oauth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "203.0.113.10",
        },
        body: JSON.stringify({
          redirect_uris: ["https://claude.ai/oauth/callback"],
        }),
      });

    for (let index = 0; index < 10; index += 1) {
      expect((await request()).status).toBe(201);
    }
    const limited = await request();
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// createAuthorizationCode mutation
// ---------------------------------------------------------------------------

describe("createAuthorizationCode mutation", () => {
  it("happy path: authenticated user → code returned + row inserted", async () => {
    const t = convexTest(schema, modules);
    const { asUser } = await seedUserWithWorkspace(t);
    const clientId = await registerClient(t);
    const { challenge } = await pkcePair();

    const result = await asUser.mutation(
      api.mcp.authorize.createAuthorizationCode,
      {
        clientId,
        redirectUri: "https://claude.ai/oauth/callback",
        codeChallenge: challenge,
        codeChallengeMethod: "S256",
        resource: AUDIENCE,
      },
    );

    expect(result.code).toMatch(/^mcp_code_[0-9a-f]{64}$/);
    expect(result.expiresAt).toBeGreaterThan(Date.now());

    // Row should exist in oauthCodes.
    const rows = await t.run(async (ctx) => {
      return await ctx.db.query("oauthCodes").collect();
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].clientId).toBe(clientId);
  });

  it("rejects unauthenticated caller", async () => {
    const t = convexTest(schema, modules);
    const clientId = await registerClient(t);
    const { challenge } = await pkcePair();

    await expect(
      t.mutation(api.mcp.authorize.createAuthorizationCode, {
        clientId,
        redirectUri: "https://claude.ai/oauth/callback",
        codeChallenge: challenge,
        codeChallengeMethod: "S256",
        resource: AUDIENCE,
      }),
    ).rejects.toThrow();
  });

  it("rejects wrong resource (audience)", async () => {
    const t = convexTest(schema, modules);
    const { asUser } = await seedUserWithWorkspace(t);
    const clientId = await registerClient(t);
    const { challenge } = await pkcePair();

    await expect(
      asUser.mutation(api.mcp.authorize.createAuthorizationCode, {
        clientId,
        redirectUri: "https://claude.ai/oauth/callback",
        codeChallenge: challenge,
        codeChallengeMethod: "S256",
        resource: "https://other-service.example/mcp",
      }),
    ).rejects.toThrow();
  });

  it("rejects unknown client_id", async () => {
    const t = convexTest(schema, modules);
    const { asUser } = await seedUserWithWorkspace(t);
    const { challenge } = await pkcePair();

    await expect(
      asUser.mutation(api.mcp.authorize.createAuthorizationCode, {
        clientId: "mcp_client_doesnotexist",
        redirectUri: "https://claude.ai/oauth/callback",
        codeChallenge: challenge,
        codeChallengeMethod: "S256",
        resource: AUDIENCE,
      }),
    ).rejects.toThrow();
  });

  it("rejects unregistered redirect_uri", async () => {
    const t = convexTest(schema, modules);
    const { asUser } = await seedUserWithWorkspace(t);
    const clientId = await registerClient(t);
    const { challenge } = await pkcePair();

    await expect(
      asUser.mutation(api.mcp.authorize.createAuthorizationCode, {
        clientId,
        redirectUri: "https://evil.example.com/cb",
        codeChallenge: challenge,
        codeChallengeMethod: "S256",
        resource: AUDIENCE,
      }),
    ).rejects.toThrow();
  });

  it("rejects invalid code_challenge shape", async () => {
    const t = convexTest(schema, modules);
    const { asUser } = await seedUserWithWorkspace(t);
    const clientId = await registerClient(t);

    await expect(
      asUser.mutation(api.mcp.authorize.createAuthorizationCode, {
        clientId,
        redirectUri: "https://claude.ai/oauth/callback",
        codeChallenge: "too-short",
        codeChallengeMethod: "S256",
        resource: AUDIENCE,
      }),
    ).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// POST /oauth/token
// ---------------------------------------------------------------------------

async function fullFlowToToken(t: ReturnType<typeof convexTest>) {
  const { asUser, userId } = await seedUserWithWorkspace(t);
  const clientId = await registerClient(t);
  const { verifier, challenge } = await pkcePair();
  const { code } = await asUser.mutation(
    api.mcp.authorize.createAuthorizationCode,
    {
      clientId,
      redirectUri: "https://claude.ai/oauth/callback",
      codeChallenge: challenge,
      codeChallengeMethod: "S256",
      resource: AUDIENCE,
    },
  );
  return { clientId, code, verifier, userId };
}

describe("POST /oauth/token", () => {
  it("happy path: code + PKCE → bearer token (and it works against /mcp)", async () => {
    const t = convexTest(schema, modules);
    const { clientId, code, verifier } = await fullFlowToToken(t);

    const res = await t.fetch("/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: clientId,
        redirect_uri: "https://claude.ai/oauth/callback",
        code_verifier: verifier,
        resource: AUDIENCE,
      }).toString(),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      access_token: string;
      token_type: string;
      expires_in: number;
      scope: string;
    };
    expect(body.access_token).toMatch(/^mcp_tok_[0-9a-f]{64}$/);
    expect(body.token_type).toBe("Bearer");
    expect(body.scope).toBe("artifacts:rw");

    // Use the token against /mcp.
    const mcpRes = await t.fetch("/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${body.access_token}`,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    });
    expect(mcpRes.status).toBe(200);
  });

  it("rejects non-form content type", async () => {
    const t = convexTest(schema, modules);
    const res = await t.fetch("/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("invalid_request");
  });

  it("rejects unsupported grant_type", async () => {
    const t = convexTest(schema, modules);
    const res = await t.fetch("/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "password" }).toString(),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("unsupported_grant_type");
  });

  it("rejects missing code_verifier (PKCE)", async () => {
    const t = convexTest(schema, modules);
    const { clientId, code } = await fullFlowToToken(t);

    const res = await t.fetch("/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: clientId,
        redirect_uri: "https://claude.ai/oauth/callback",
        resource: AUDIENCE,
      }).toString(),
    });
    expect(res.status).toBe(400);
  });

  it("rejects PKCE verifier mismatch", async () => {
    const t = convexTest(schema, modules);
    const { clientId, code } = await fullFlowToToken(t);

    const wrongVerifier =
      "wrong_verifier_wrong_verifier_wrong_verifier_wrong_verifier_123";
    const res = await t.fetch("/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: clientId,
        redirect_uri: "https://claude.ai/oauth/callback",
        code_verifier: wrongVerifier,
        resource: AUDIENCE,
      }).toString(),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("invalid_grant");
  });

  it("does not consume a code when PKCE verification fails", async () => {
    const t = convexTest(schema, modules);
    const { clientId, code, verifier } = await fullFlowToToken(t);
    const request = (codeVerifier: string) =>
      t.fetch("/oauth/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          client_id: clientId,
          redirect_uri: "https://claude.ai/oauth/callback",
          code_verifier: codeVerifier,
          resource: AUDIENCE,
        }).toString(),
      });

    const wrongVerifier =
      "wrong_verifier_wrong_verifier_wrong_verifier_wrong_verifier_123";
    expect((await request(wrongVerifier)).status).toBe(400);
    expect((await request(verifier)).status).toBe(200);
  });

  it("rate limits repeated token exchanges by IP", async () => {
    const t = convexTest(schema, modules);
    const request = () =>
      t.fetch("/oauth/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "X-Forwarded-For": "203.0.113.11",
        },
        body: new URLSearchParams({ grant_type: "password" }).toString(),
      });

    for (let index = 0; index < 30; index += 1) {
      expect((await request()).status).toBe(400);
    }
    const limited = await request();
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBeTruthy();
  });

  it("rejects code replay (one-time use)", async () => {
    const t = convexTest(schema, modules);
    const { clientId, code, verifier } = await fullFlowToToken(t);

    const form = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: clientId,
      redirect_uri: "https://claude.ai/oauth/callback",
      code_verifier: verifier,
      resource: AUDIENCE,
    }).toString();

    const first = await t.fetch("/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
    });
    expect(first.status).toBe(200);
    const second = await t.fetch("/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
    });
    expect(second.status).toBe(400);
    const body = (await second.json()) as { error: string };
    expect(body.error).toBe("invalid_grant");
  });

  it("rejects wrong client_id for the code", async () => {
    const t = convexTest(schema, modules);
    const { code, verifier } = await fullFlowToToken(t);
    const otherClientId = await registerClient(t, [
      "https://claude.ai/oauth/callback",
    ]);

    const res = await t.fetch("/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: otherClientId,
        redirect_uri: "https://claude.ai/oauth/callback",
        code_verifier: verifier,
        resource: AUDIENCE,
      }).toString(),
    });
    expect(res.status).toBe(400);
  });

  it("rejects wrong redirect_uri for the code", async () => {
    const t = convexTest(schema, modules);
    const { clientId, code, verifier } = await fullFlowToToken(t);
    // Register a second redirect_uri on the same client.
    await t.run(async (ctx) => {
      const row = await ctx.db
        .query("oauthClients")
        .withIndex("by_clientId", (q) => q.eq("clientId", clientId))
        .unique();
      if (row) {
        await ctx.db.patch(row._id, {
          redirectUris: [...row.redirectUris, "https://claude.ai/other"],
        });
      }
    });

    const res = await t.fetch("/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: clientId,
        redirect_uri: "https://claude.ai/other",
        code_verifier: verifier,
        resource: AUDIENCE,
      }).toString(),
    });
    expect(res.status).toBe(400);
  });

  it("rejects wrong resource (audience)", async () => {
    const t = convexTest(schema, modules);
    const { clientId, code, verifier } = await fullFlowToToken(t);

    const res = await t.fetch("/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: clientId,
        redirect_uri: "https://claude.ai/oauth/callback",
        code_verifier: verifier,
        resource: "https://other-service.example/mcp",
      }).toString(),
    });
    expect(res.status).toBe(400);
  });

  it("rejects expired authorization code", async () => {
    const t = convexTest(schema, modules);
    const { asUser } = await seedUserWithWorkspace(t);
    const clientId = await registerClient(t);
    const { verifier, challenge } = await pkcePair();

    const { code } = await asUser.mutation(
      api.mcp.authorize.createAuthorizationCode,
      {
        clientId,
        redirectUri: "https://claude.ai/oauth/callback",
        codeChallenge: challenge,
        codeChallengeMethod: "S256",
        resource: AUDIENCE,
      },
    );
    // Backdate the code's expiry.
    const codeHash = await hashToken(code);
    await t.run(async (ctx) => {
      const row = await ctx.db
        .query("oauthCodes")
        .withIndex("by_codeHash", (q) => q.eq("codeHash", codeHash))
        .unique();
      if (row) {
        await ctx.db.patch(row._id, { expiresAt: Date.now() - 1000 });
      }
    });

    const res = await t.fetch("/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: clientId,
        redirect_uri: "https://claude.ai/oauth/callback",
        code_verifier: verifier,
        resource: AUDIENCE,
      }).toString(),
    });
    expect(res.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// POST /oauth/revoke
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Dashboard token management (listMyTokens + revokeMyToken)
// ---------------------------------------------------------------------------

describe("dashboard token management", () => {
  it("listMyTokens returns only the caller's tokens, newest first", async () => {
    const t = convexTest(schema, modules);
    const { asUser, userId } = await seedUserWithWorkspace(t);
    // Seed two tokens for our user + one for a stranger.
    await t.run(async (ctx) => {
      const now = Date.now();
      const ws = (await ctx.db.query("workspaces").take(1))[0]._id;
      await ctx.db.insert("oauthClients", {
        clientId: "mcp_client_aaa",
        clientName: "Alpha",
        redirectUris: ["https://claude.ai/oauth/callback"],
        createdAt: now,
      });
      await ctx.db.insert("mcpTokens", {
        tokenHash: "h1",
        userId,
        workspaceId: ws,
        clientId: "mcp_client_aaa",
        scopes: ["artifacts:rw"],
        audience: AUDIENCE,
        createdAt: now - 1000,
        expiresAt: now + 100000,
      });
      await ctx.db.insert("mcpTokens", {
        tokenHash: "h2",
        userId,
        workspaceId: ws,
        clientId: "mcp_client_aaa",
        scopes: ["artifacts:rw"],
        audience: AUDIENCE,
        createdAt: now,
        expiresAt: now + 100000,
      });
      // Stranger.
      const otherUser = await ctx.db.insert("users", {
        plan: "free",
        createdAt: now,
        updatedAt: now,
      });
      await ctx.db.insert("mcpTokens", {
        tokenHash: "h3",
        userId: otherUser,
        workspaceId: ws,
        clientId: "mcp_client_aaa",
        scopes: ["artifacts:rw"],
        audience: AUDIENCE,
        createdAt: now,
        expiresAt: now + 100000,
      });
    });

    const result = await asUser.query(api.mcp.authorize.listMyTokens, {});
    expect(result).toHaveLength(2);
    expect(result[0].createdAt).toBeGreaterThan(result[1].createdAt);
    expect(result.every((r: { clientName?: string }) => r.clientName === "Alpha")).toBe(true);
  });

  it("revokeMyToken revokes a token the caller owns", async () => {
    const t = convexTest(schema, modules);
    const { asUser, userId } = await seedUserWithWorkspace(t);
    const tokenId = await t.run(async (ctx) => {
      const ws = (await ctx.db.query("workspaces").take(1))[0]._id;
      return await ctx.db.insert("mcpTokens", {
        tokenHash: "hrev",
        userId,
        workspaceId: ws,
        clientId: "mcp_client_rev",
        scopes: ["artifacts:rw"],
        audience: AUDIENCE,
        createdAt: Date.now(),
        expiresAt: Date.now() + 100000,
      });
    });

    await asUser.mutation(api.mcp.authorize.revokeMyToken, { tokenId });

    const row = await t.run(async (ctx) => await ctx.db.get(tokenId));
    expect(row?.revokedAt).toBeTypeOf("number");
  });

  it("revokeMyToken refuses tokens owned by a different user", async () => {
    const t = convexTest(schema, modules);
    const { asUser } = await seedUserWithWorkspace(t);
    const otherUserTokenId = await t.run(async (ctx) => {
      const ws = (await ctx.db.query("workspaces").take(1))[0]._id;
      const other = await ctx.db.insert("users", {
        plan: "free",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      return await ctx.db.insert("mcpTokens", {
        tokenHash: "hother",
        userId: other,
        workspaceId: ws,
        clientId: "mcp_client_rev",
        scopes: ["artifacts:rw"],
        audience: AUDIENCE,
        createdAt: Date.now(),
        expiresAt: Date.now() + 100000,
      });
    });

    await expect(
      asUser.mutation(api.mcp.authorize.revokeMyToken, {
        tokenId: otherUserTokenId,
      }),
    ).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// POST /admin/mcp/seed-test-token (E2E smoke helper)
// ---------------------------------------------------------------------------

describe("POST /admin/mcp/seed-test-token", () => {
  beforeEach(() => {
    process.env.ADMIN_SECRET = "test-admin-secret";
  });
  afterEach(() => {
    delete process.env.ADMIN_SECRET;
  });

  it("returns 401 without the admin secret", async () => {
    const t = convexTest(schema, modules);
    const res = await t.fetch("/admin/mcp/seed-test-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(401);
  });

  it("mints a token that works against /mcp", async () => {
    const t = convexTest(schema, modules);
    const seed = await t.fetch("/admin/mcp/seed-test-token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Secret": "test-admin-secret",
      },
      body: JSON.stringify({
        email: "smoke@e2e.test",
        plan: "pro",
        client_name: "Smoke",
      }),
    });
    expect(seed.status).toBe(200);
    const body = (await seed.json()) as {
      access_token: string;
      mcp_url: string;
    };
    expect(body.access_token).toMatch(/^mcp_tok_[0-9a-f]{64}$/);
    expect(body.mcp_url).toBe(AUDIENCE);

    const res = await t.fetch("/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${body.access_token}`,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    });
    expect(res.status).toBe(200);
  });
});

describe("POST /oauth/revoke", () => {
  it("revokes an issued token and subsequent /mcp calls fail with 401", async () => {
    const t = convexTest(schema, modules);
    const { clientId, code, verifier } = await fullFlowToToken(t);
    const tokenRes = await t.fetch("/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: clientId,
        redirect_uri: "https://claude.ai/oauth/callback",
        code_verifier: verifier,
        resource: AUDIENCE,
      }).toString(),
    });
    const { access_token } = (await tokenRes.json()) as { access_token: string };

    const revokeRes = await t.fetch("/oauth/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: access_token }).toString(),
    });
    expect(revokeRes.status).toBe(200);

    const mcpRes = await t.fetch("/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${access_token}`,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    });
    expect(mcpRes.status).toBe(401);
  });

  it("returns 200 for an unknown token (per RFC 7009 §2.2)", async () => {
    const t = convexTest(schema, modules);
    const res = await t.fetch("/oauth/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: "mcp_tok_unknown" }).toString(),
    });
    expect(res.status).toBe(200);
  });

  it("rejects missing token param", async () => {
    const t = convexTest(schema, modules);
    const res = await t.fetch("/oauth/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "",
    });
    expect(res.status).toBe(400);
  });
});
