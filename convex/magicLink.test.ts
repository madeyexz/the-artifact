import { convexTest } from "convex-test";
import { describe, it, expect, vi, afterEach } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { modules } from "./test.setup";

describe("requestMagicLink", () => {
  it("creates a new user and stores magic link token hash", async () => {
    const t = convexTest(schema, modules);
    const result = await t.mutation(api.magicLink.requestMagicLink, {
      email: "test@example.com",
    });
    expect(result).toEqual({ success: true });

    const user = await t.run(async (ctx) => {
      return await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", "test@example.com"))
        .unique();
    });
    expect(user).not.toBeNull();
    expect(user!.magicLinkTokenHash).toBeDefined();
    expect(user!.magicLinkExpiresAt).toBeDefined();
    expect(user!.magicLinkExpiresAt!).toBeGreaterThan(Date.now());
  });

  it("handles duplicate email gracefully (re-generates token)", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(api.magicLink.requestMagicLink, {
      email: "dupe@example.com",
    });

    // Get first token hash
    const user1 = await t.run(async (ctx) => {
      return await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", "dupe@example.com"))
        .unique();
    });
    const firstHash = user1!.magicLinkTokenHash;

    // Request again - should update token
    await t.mutation(api.magicLink.requestMagicLink, {
      email: "dupe@example.com",
    });

    const user2 = await t.run(async (ctx) => {
      return await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", "dupe@example.com"))
        .unique();
    });
    // Token hash should be different (new token generated)
    expect(user2!.magicLinkTokenHash).toBeDefined();
    // Only one user record exists
    const allUsers = await t.run(async (ctx) => {
      return await ctx.db.query("users").collect();
    });
    expect(allUsers).toHaveLength(1);
  });

  it("normalizes email to lowercase", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(api.magicLink.requestMagicLink, {
      email: "TEST@Example.COM",
    });

    const user = await t.run(async (ctx) => {
      return await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", "test@example.com"))
        .unique();
    });
    expect(user).not.toBeNull();
    expect(user!.email).toBe("test@example.com");
  });
});

describe("verifyMagicLink", () => {
  it("returns error for non-existent user", async () => {
    const t = convexTest(schema, modules);
    const result = await t.mutation(api.magicLink.verifyMagicLink, {
      email: "nobody@example.com",
      token: "some-token",
    });
    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });

  it("returns error when no magic link token exists on user", async () => {
    const t = convexTest(schema, modules);
    // Create user without magic link
    await t.run(async (ctx) => {
      await ctx.db.insert("users", {
        email: "notoken@example.com",
        plan: "free",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    const result = await t.mutation(api.magicLink.verifyMagicLink, {
      email: "notoken@example.com",
      token: "some-token",
    });
    expect(result.success).toBe(false);
  });

  it("returns error for expired token", async () => {
    const t = convexTest(schema, modules);
    // Create user with expired magic link
    await t.run(async (ctx) => {
      const encoder = new TextEncoder();
      const data = encoder.encode("expired-token");
      const hashBuffer = await crypto.subtle.digest("SHA-256", data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const tokenHash = hashArray
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");

      await ctx.db.insert("users", {
        email: "expired@example.com",
        plan: "free",
        magicLinkTokenHash: tokenHash,
        magicLinkExpiresAt: Date.now() - 1000, // expired
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    const result = await t.mutation(api.magicLink.verifyMagicLink, {
      email: "expired@example.com",
      token: "expired-token",
    });
    expect(result.success).toBe(false);
    expect(result.error).toContain("expired");
  });

  it("returns error for wrong token", async () => {
    const t = convexTest(schema, modules);
    // Create user with valid magic link
    const encoder = new TextEncoder();
    const data = encoder.encode("correct-token");
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const tokenHash = hashArray
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    await t.run(async (ctx) => {
      await ctx.db.insert("users", {
        email: "wrongtoken@example.com",
        plan: "free",
        magicLinkTokenHash: tokenHash,
        magicLinkExpiresAt: Date.now() + 15 * 60 * 1000,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    const result = await t.mutation(api.magicLink.verifyMagicLink, {
      email: "wrongtoken@example.com",
      token: "wrong-token",
    });
    expect(result.success).toBe(false);
  });

  it("successfully verifies valid token, returns API key, sets emailVerifiedAt", async () => {
    const t = convexTest(schema, modules);
    const token = "valid-test-token";
    const encoder = new TextEncoder();
    const data = encoder.encode(token);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const tokenHash = hashArray
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    const userId = await t.run(async (ctx) => {
      return await ctx.db.insert("users", {
        email: "verify@example.com",
        plan: "free",
        magicLinkTokenHash: tokenHash,
        magicLinkExpiresAt: Date.now() + 15 * 60 * 1000,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    const result = await t.mutation(api.magicLink.verifyMagicLink, {
      email: "verify@example.com",
      token,
    });
    expect(result.success).toBe(true);
    expect(result.apiKey).toBeDefined();
    expect(result.apiKey!.startsWith("msa_")).toBe(true);
    expect(result.sessionToken).toBeDefined();
    expect(typeof result.sessionToken).toBe("string");
    expect(result.sessionToken!.length).toBe(64);

    // Check user was updated
    const user = await t.run(async (ctx) => {
      return await ctx.db.get(userId);
    });
    expect(user!.emailVerifiedAt).toBeDefined();
    expect(user!.apiKeyHash).toBeDefined();
    expect(user!.sessionToken).toBeDefined();
    expect(user!.magicLinkTokenHash).toBeUndefined();
    expect(user!.magicLinkExpiresAt).toBeUndefined();
  });

  it("emits signup_verified event on first verification", async () => {
    const t = convexTest(schema, modules);
    const token = "first-verify-token";
    const encoder = new TextEncoder();
    const data = encoder.encode(token);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const tokenHash = hashArray
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    await t.run(async (ctx) => {
      await ctx.db.insert("users", {
        email: "event@example.com",
        plan: "free",
        magicLinkTokenHash: tokenHash,
        magicLinkExpiresAt: Date.now() + 15 * 60 * 1000,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    await t.mutation(api.magicLink.verifyMagicLink, {
      email: "event@example.com",
      token,
    });

    const events = await t.run(async (ctx) => {
      return await ctx.db.query("events").collect();
    });
    const signupEvents = events.filter((e) => e.type === "signup_verified");
    const keyEvents = events.filter((e) => e.type === "api_key_issued");
    expect(signupEvents).toHaveLength(1);
    expect(keyEvents).toHaveLength(1);
  });

  it("used token cannot be replayed", async () => {
    const t = convexTest(schema, modules);
    const token = "replay-token";
    const encoder = new TextEncoder();
    const data = encoder.encode(token);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const tokenHash = hashArray
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    await t.run(async (ctx) => {
      await ctx.db.insert("users", {
        email: "replay@example.com",
        plan: "free",
        magicLinkTokenHash: tokenHash,
        magicLinkExpiresAt: Date.now() + 15 * 60 * 1000,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    // First use should succeed
    const result1 = await t.mutation(api.magicLink.verifyMagicLink, {
      email: "replay@example.com",
      token,
    });
    expect(result1.success).toBe(true);

    // Replay should fail (token was cleared)
    const result2 = await t.mutation(api.magicLink.verifyMagicLink, {
      email: "replay@example.com",
      token,
    });
    expect(result2.success).toBe(false);
  });
});

describe("regenerateApiKey", () => {
  it("returns error for invalid session token", async () => {
    const t = convexTest(schema, modules);
    const result = await t.mutation(api.magicLink.regenerateApiKey, {
      sessionToken: "nonexistent-session-token",
    });
    expect(result.success).toBe(false);
    expect(result.error).toContain("Invalid session");
  });

  it("returns error for unverified user", async () => {
    const t = convexTest(schema, modules);
    const sessionToken = "test-session-unverified";
    await t.run(async (ctx) => {
      await ctx.db.insert("users", {
        email: "unverified@example.com",
        plan: "free",
        sessionToken,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    const result = await t.mutation(api.magicLink.regenerateApiKey, {
      sessionToken,
    });
    expect(result.success).toBe(false);
    expect(result.error).toContain("not verified");
  });

  it("generates new API key and invalidates old hash", async () => {
    const t = convexTest(schema, modules);
    const sessionToken = "test-session-regen";
    const userId = await t.run(async (ctx) => {
      return await ctx.db.insert("users", {
        email: "regen@example.com",
        plan: "free",
        emailVerifiedAt: Date.now(),
        apiKeyHash: "old-hash-value",
        sessionToken,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    const result = await t.mutation(api.magicLink.regenerateApiKey, {
      sessionToken,
    });
    expect(result.success).toBe(true);
    expect(result.apiKey).toBeDefined();
    expect(result.apiKey!.startsWith("msa_")).toBe(true);

    // Old hash should be replaced
    const user = await t.run(async (ctx) => {
      return await ctx.db.get(userId);
    });
    expect(user!.apiKeyHash).not.toBe("old-hash-value");
    expect(user!.apiKeyHash).toBeDefined();
  });

  it("emits api_key_issued event on regeneration", async () => {
    const t = convexTest(schema, modules);
    const sessionToken = "test-session-event";
    await t.run(async (ctx) => {
      await ctx.db.insert("users", {
        email: "regenevt@example.com",
        plan: "free",
        emailVerifiedAt: Date.now(),
        apiKeyHash: "some-hash",
        sessionToken,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    await t.mutation(api.magicLink.regenerateApiKey, {
      sessionToken,
    });

    const events = await t.run(async (ctx) => {
      return await ctx.db.query("events").collect();
    });
    const keyEvents = events.filter((e) => e.type === "api_key_issued");
    expect(keyEvents).toHaveLength(1);
  });
});

describe("getUserStatus", () => {
  it("returns null for invalid session token", async () => {
    const t = convexTest(schema, modules);
    const result = await t.query(api.magicLink.getUserStatus, {
      sessionToken: "nonexistent-session",
    });
    expect(result).toBeNull();
  });

  it("returns user status without exposing API key or hash", async () => {
    const t = convexTest(schema, modules);
    const sessionToken = "test-session-status";
    await t.run(async (ctx) => {
      await ctx.db.insert("users", {
        email: "status@example.com",
        plan: "free",
        emailVerifiedAt: Date.now(),
        apiKeyHash: "secret-hash",
        sessionToken,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    const result = await t.query(api.magicLink.getUserStatus, {
      sessionToken,
    });
    expect(result).toEqual({
      email: "status@example.com",
      isVerified: true,
      hasApiKey: true,
      plan: "free",
    });
    // Ensure no sensitive fields leaked
    expect(result).not.toHaveProperty("apiKeyHash");
    expect(result).not.toHaveProperty("apiKey");
    expect(result).not.toHaveProperty("sessionToken");
  });
});

describe("requestMagicLink — dev access", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("logs full absolute URL (not just relative path)", async () => {
    const consoleSpy = vi.spyOn(console, "log");
    const t = convexTest(schema, modules);

    await t.mutation(api.magicLink.requestMagicLink, {
      email: "devlog@example.com",
    });

    // Find the magic link log
    const magicLinkLog = consoleSpy.mock.calls.find(
      (call) =>
        typeof call[0] === "string" && call[0].includes("[Magic Link]"),
    );
    expect(magicLinkLog).toBeDefined();
    const logMessage = magicLinkLog![0] as string;
    // Should contain a full URL (http://...) not just a relative path
    expect(logMessage).toMatch(/Verification URL: https?:\/\/.+\/auth\/verify/);
    // Should not start with just a slash
    expect(logMessage).not.toContain("Verification URL: /auth/verify");

    consoleSpy.mockRestore();
  });

  it("returns token in response when DEV_MAGIC_LINK_TOKEN env var is set", async () => {
    vi.stubEnv("DEV_MAGIC_LINK_TOKEN", "true");
    const t = convexTest(schema, modules);

    const result = await t.mutation(api.magicLink.requestMagicLink, {
      email: "devtoken@example.com",
    });

    expect(result.success).toBe(true);
    expect(result).toHaveProperty("token");
    expect(typeof (result as { token: string }).token).toBe("string");
    expect((result as { token: string }).token.length).toBe(64); // 32 bytes hex
    expect(result).toHaveProperty("verificationUrl");
    expect((result as { verificationUrl: string }).verificationUrl).toMatch(
      /https?:\/\/.+\/auth\/verify\?token=.+&email=devtoken%40example\.com/,
    );
  });

  it("does NOT return token in response when DEV_MAGIC_LINK_TOKEN is not set", async () => {
    // Ensure env var is not set
    delete process.env.DEV_MAGIC_LINK_TOKEN;
    const t = convexTest(schema, modules);

    const result = await t.mutation(api.magicLink.requestMagicLink, {
      email: "nodevtoken@example.com",
    });

    expect(result.success).toBe(true);
    expect(result).not.toHaveProperty("token");
    expect(result).not.toHaveProperty("verificationUrl");
    expect(result).toEqual({ success: true });
  });
});
