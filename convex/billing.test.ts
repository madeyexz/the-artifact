import { convexTest } from "convex-test";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import schema from "./schema";
import { modules } from "./test.setup";
import { hashApiKey } from "./auth";
import { internal } from "./_generated/api";
import { FREE_TIER_ARTIFACT_LIMIT, FREE_TIER_TTL_MS } from "./artifacts";

/**
 * Helper: create a verified user with an API key in the test DB.
 */
async function seedUser(
  t: ReturnType<typeof convexTest>,
  opts?: {
    plan?: "free" | "pro";
    email?: string;
    lemonSqueezyCustomerId?: string;
  },
) {
  const plan = opts?.plan ?? "free";
  const email = opts?.email ?? "test@example.com";
  const apiKey = `msa_${"a".repeat(64)}`;
  const apiKeyHash = await hashApiKey(apiKey);

  const userId = await t.run(async (ctx) => {
    return await ctx.db.insert("users", {
      email,
      emailVerifiedAt: Date.now(),
      apiKeyHash,
      plan,
      lemonSqueezyCustomerId: opts?.lemonSqueezyCustomerId,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  });

  return { userId, apiKey, apiKeyHash };
}

/**
 * Helper: create a second user with a different API key.
 */
async function seedUser2(
  t: ReturnType<typeof convexTest>,
  opts?: {
    plan?: "free" | "pro";
    email?: string;
    lemonSqueezyCustomerId?: string;
  },
) {
  const plan = opts?.plan ?? "free";
  const email = opts?.email ?? "user2@example.com";
  const apiKey = `msa_${"b".repeat(64)}`;
  const apiKeyHash = await hashApiKey(apiKey);

  const userId = await t.run(async (ctx) => {
    return await ctx.db.insert("users", {
      email,
      emailVerifiedAt: Date.now(),
      apiKeyHash,
      plan,
      lemonSqueezyCustomerId: opts?.lemonSqueezyCustomerId,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  });

  return { userId, apiKey, apiKeyHash };
}

/**
 * Helper: create an artifact directly in the DB.
 */
async function seedArtifact(
  t: ReturnType<typeof convexTest>,
  userId: any,
  opts?: {
    artifactId?: string;
    html?: string;
    expiresAt?: number;
    deletedAt?: number;
  },
) {
  const artifactId = opts?.artifactId ?? `art${Date.now()}${Math.random()}`;
  const html = opts?.html ?? "<h1>Hello</h1>";

  const storageId = await t.run(async (ctx) => {
    return await ctx.storage.store(
      new Blob([html], { type: "text/html" }),
    );
  });

  const docId = await t.run(async (ctx) => {
    return await ctx.db.insert("artifacts", {
      artifactId,
      ownerId: userId,
      storageId,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      expiresAt: opts?.expiresAt,
      deletedAt: opts?.deletedAt,
      viewCount: 0,
    });
  });

  return { artifactId, storageId, docId };
}

/**
 * Helper: build a valid LemonSqueezy webhook payload.
 */
function buildWebhookPayload(
  eventName: string,
  customData: Record<string, string>,
  attributes: Record<string, unknown> = {},
) {
  return {
    meta: {
      event_name: eventName,
      custom_data: customData,
    },
    data: {
      type: "subscriptions",
      id: "sub_123456",
      attributes: {
        store_id: 12345,
        customer_id: 67890,
        order_id: 11111,
        product_id: 22222,
        variant_id: 33333,
        product_name: "Pro Plan",
        variant_name: "Monthly",
        user_name: "Test User",
        user_email: "test@example.com",
        status: "active",
        status_formatted: "Active",
        cancelled: false,
        trial_ends_at: null,
        renews_at: "2026-04-19T00:00:00.000000Z",
        ends_at: null,
        created_at: "2026-03-19T00:00:00.000000Z",
        updated_at: "2026-03-19T00:00:00.000000Z",
        test_mode: true,
        urls: {
          update_payment_method: "https://app.lemonsqueezy.com/update",
          customer_portal: "https://app.lemonsqueezy.com/portal",
        },
        ...attributes,
      },
      relationships: {},
      links: { self: "https://api.lemonsqueezy.com/v1/subscriptions/sub_123456" },
    },
  };
}

/**
 * Helper: compute HMAC-SHA256 signature for webhook body.
 */
async function computeSignature(
  body: string,
  secret: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signatureBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(body),
  );
  return Array.from(new Uint8Array(signatureBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// ============================================================================
// Checkout Link Generation
// ============================================================================

describe("Checkout link generation", () => {
  it("rejects checkout if user is already Pro (VAL-BILL-013)", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t, { plan: "pro" });

    try {
      await t.action(internal.billingActions.createCheckoutUrl, {
        userId,
      });
      expect.fail("Should have thrown for already-pro user");
    } catch (error: any) {
      expect(error.message).toContain("already");
    }
  });

  it("rejects checkout when LEMONSQUEEZY_API_KEY is not configured", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t, { plan: "free" });

    // In test env, API key is not set — should throw
    try {
      await t.action(internal.billingActions.createCheckoutUrl, {
        userId,
      });
      expect.fail("Should have thrown for missing API key");
    } catch (error: any) {
      expect(error.message).toContain("LEMONSQUEEZY_API_KEY");
    }
  });
});

// ============================================================================
// Shared webhook test helpers
// ============================================================================

const WEBHOOK_SECRET = "test_webhook_secret";

/**
 * Helper: send a webhook to the test server with correct signature.
 */
async function sendWebhook(
  t: ReturnType<typeof convexTest>,
  payload: Record<string, unknown>,
) {
  const body = JSON.stringify(payload);
  const signature = await computeSignature(body, WEBHOOK_SECRET);
  process.env.LEMONSQUEEZY_WEBHOOK_SECRET = WEBHOOK_SECRET;
  const response = await t.fetch("/webhooks/lemonsqueezy", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Signature": signature,
    },
    body,
  });
  delete process.env.LEMONSQUEEZY_WEBHOOK_SECRET;
  return response;
}

// ============================================================================
// Webhook Signature Verification
// ============================================================================

describe("Webhook signature verification", () => {
  it("returns 401 for missing X-Signature header (VAL-BILL-005)", async () => {
    const t = convexTest(schema, modules);
    process.env.LEMONSQUEEZY_WEBHOOK_SECRET = WEBHOOK_SECRET;

    try {
      const payload = buildWebhookPayload("subscription_created", {
        user_id: "fake",
      });
      const body = JSON.stringify(payload);

      const response = await t.fetch("/webhooks/lemonsqueezy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      expect(response.status).toBe(401);
    } finally {
      delete process.env.LEMONSQUEEZY_WEBHOOK_SECRET;
    }
  });

  it("returns 401 for invalid X-Signature header (VAL-BILL-005)", async () => {
    const t = convexTest(schema, modules);
    process.env.LEMONSQUEEZY_WEBHOOK_SECRET = WEBHOOK_SECRET;

    try {
      const payload = buildWebhookPayload("subscription_created", {
        user_id: "fake",
      });
      const body = JSON.stringify(payload);

      const response = await t.fetch("/webhooks/lemonsqueezy", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Signature": "invalidsignature",
        },
        body,
      });
      expect(response.status).toBe(401);
    } finally {
      delete process.env.LEMONSQUEEZY_WEBHOOK_SECRET;
    }
  });

  it("accepts valid signature and processes webhook", async () => {
    const t = convexTest(schema, modules);
    process.env.LEMONSQUEEZY_WEBHOOK_SECRET = WEBHOOK_SECRET;

    try {
      // Set up user and env
      const { userId } = await seedUser(t, { plan: "free" });

      // Get the user ID string for custom_data
      const userIdStr = await t.run(async (ctx) => {
        const user = await ctx.db.get(userId);
        return user!._id;
      });

      const payload = buildWebhookPayload("subscription_created", {
        user_id: userIdStr,
      });
      const body = JSON.stringify(payload);
      const signature = await computeSignature(body, WEBHOOK_SECRET);

      const response = await t.fetch("/webhooks/lemonsqueezy", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Signature": signature,
        },
        body,
      });
      expect(response.status).toBe(200);
    } finally {
      delete process.env.LEMONSQUEEZY_WEBHOOK_SECRET;
    }
  });
});

// ============================================================================
// subscription_created — Upgrade to Pro
// ============================================================================

describe("subscription_created webhook", () => {
  it("upgrades user to Pro plan (VAL-BILL-002)", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t, { plan: "free" });

    const userIdStr = userId as string;
    const payload = buildWebhookPayload("subscription_created", {
      user_id: userIdStr,
    });
    const response = await sendWebhook(t, payload);
    expect(response.status).toBe(200);

    // Verify user is now Pro
    const user = await t.run(async (ctx) => {
      return await ctx.db.get(userId);
    });
    expect(user!.plan).toBe("pro");
  });

  it("stores lemonSqueezyCustomerId on user (VAL-BILL-002)", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t, { plan: "free" });

    const userIdStr = userId as string;
    const payload = buildWebhookPayload("subscription_created", {
      user_id: userIdStr,
    });
    await sendWebhook(t, payload);

    const user = await t.run(async (ctx) => {
      return await ctx.db.get(userId);
    });
    expect(user!.lemonSqueezyCustomerId).toBe("67890");
  });

  it("emits plan_upgraded event (VAL-BILL-002)", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t, { plan: "free" });

    const userIdStr = userId as string;
    const payload = buildWebhookPayload("subscription_created", {
      user_id: userIdStr,
    });
    await sendWebhook(t, payload);

    const events = await t.run(async (ctx) => {
      return await ctx.db.query("events").collect();
    });
    const upgradeEvents = events.filter((e) => e.type === "plan_upgraded");
    expect(upgradeEvents).toHaveLength(1);
    expect(upgradeEvents[0].userId).toEqual(userId);
  });

  it("upgrade removes expiresAt from existing artifacts (VAL-BILL-010)", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t, { plan: "free" });

    // Create artifacts with expiresAt (free tier)
    const { docId: doc1 } = await seedArtifact(t, userId, {
      artifactId: "art_upgrade1",
      expiresAt: Date.now() + FREE_TIER_TTL_MS,
    });
    const { docId: doc2 } = await seedArtifact(t, userId, {
      artifactId: "art_upgrade2",
      expiresAt: Date.now() + FREE_TIER_TTL_MS,
    });

    const userIdStr = userId as string;
    const payload = buildWebhookPayload("subscription_created", {
      user_id: userIdStr,
    });
    await sendWebhook(t, payload);

    // Verify expiresAt is cleared on both artifacts
    const art1 = await t.run(async (ctx) => ctx.db.get(doc1));
    const art2 = await t.run(async (ctx) => ctx.db.get(doc2));
    expect(art1!.expiresAt).toBeUndefined();
    expect(art2!.expiresAt).toBeUndefined();
  });
});

// ============================================================================
// subscription_updated — Sync state
// ============================================================================

describe("subscription_updated webhook", () => {
  it("handles subscription_updated gracefully (VAL-BILL-017)", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t, {
      plan: "pro",
      lemonSqueezyCustomerId: "67890",
    });

    const userIdStr = userId as string;
    const payload = buildWebhookPayload(
      "subscription_updated",
      { user_id: userIdStr },
      { status: "active", cancelled: false },
    );
    const response = await sendWebhook(t, payload);
    expect(response.status).toBe(200);

    // User should still be Pro
    const user = await t.run(async (ctx) => ctx.db.get(userId));
    expect(user!.plan).toBe("pro");
  });

  it("cancelled subscription keeps Pro until ends_at (VAL-BILL-003)", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t, {
      plan: "pro",
      lemonSqueezyCustomerId: "67890",
    });

    const userIdStr = userId as string;
    const payload = buildWebhookPayload(
      "subscription_updated",
      { user_id: userIdStr },
      {
        status: "cancelled",
        cancelled: true,
        ends_at: "2026-12-31T00:00:00.000000Z",
      },
    );
    const response = await sendWebhook(t, payload);
    expect(response.status).toBe(200);

    // User should still be Pro (cancelled = grace period)
    const user = await t.run(async (ctx) => ctx.db.get(userId));
    expect(user!.plan).toBe("pro");
  });
});

// ============================================================================
// subscription_expired — Downgrade to free
// ============================================================================

describe("subscription_expired webhook", () => {
  it("downgrades user to free plan (VAL-BILL-004)", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t, {
      plan: "pro",
      lemonSqueezyCustomerId: "67890",
    });

    const userIdStr = userId as string;
    const payload = buildWebhookPayload(
      "subscription_expired",
      { user_id: userIdStr },
      { status: "expired" },
    );
    const response = await sendWebhook(t, payload);
    expect(response.status).toBe(200);

    const user = await t.run(async (ctx) => ctx.db.get(userId));
    expect(user!.plan).toBe("free");
  });

  it("downgrade applies expiresAt to existing artifacts (VAL-BILL-016)", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t, {
      plan: "pro",
      lemonSqueezyCustomerId: "67890",
    });

    // Pro user has artifacts without expiresAt
    const { docId: doc1 } = await seedArtifact(t, userId, {
      artifactId: "pro_art1",
    });
    const { docId: doc2 } = await seedArtifact(t, userId, {
      artifactId: "pro_art2",
    });

    const userIdStr = userId as string;
    const beforeDowngrade = Date.now();
    const payload = buildWebhookPayload(
      "subscription_expired",
      { user_id: userIdStr },
      { status: "expired" },
    );
    await sendWebhook(t, payload);

    // Verify expiresAt is now set on both artifacts (24h from now)
    const art1 = await t.run(async (ctx) => ctx.db.get(doc1));
    const art2 = await t.run(async (ctx) => ctx.db.get(doc2));
    expect(art1!.expiresAt).toBeDefined();
    expect(art2!.expiresAt).toBeDefined();
    // Should be ~24h from now
    expect(art1!.expiresAt!).toBeGreaterThanOrEqual(
      beforeDowngrade + FREE_TIER_TTL_MS - 1000,
    );
  });

  it("downgrade re-applies free limits (VAL-BILL-009)", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t, {
      plan: "pro",
      lemonSqueezyCustomerId: "67890",
    });

    // Create more than free limit artifacts
    for (let i = 0; i < 5; i++) {
      await seedArtifact(t, userId, {
        artifactId: `lots_${i}`,
      });
    }

    const userIdStr = userId as string;
    const payload = buildWebhookPayload(
      "subscription_expired",
      { user_id: userIdStr },
      { status: "expired" },
    );
    await sendWebhook(t, payload);

    // Free user with >3 artifacts should not be able to create more
    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Should be blocked</h1>",
    });
    expect(response.status).toBe(403);
  });
});

// ============================================================================
// Unknown event / unmatched customer
// ============================================================================

describe("Webhook edge cases", () => {
  it("unknown event returns 200 safely (VAL-BILL-014)", async () => {
    const t = convexTest(schema, modules);

    const payload = buildWebhookPayload("order_created", { user_id: "fake" });
    const response = await sendWebhook(t, payload);
    expect(response.status).toBe(200);
  });

  it("unmatched customer handled gracefully (VAL-BILL-015)", async () => {
    const t = convexTest(schema, modules);

    // Use a non-existent user_id
    const payload = buildWebhookPayload("subscription_created", {
      user_id: "nonexistent_user_id",
    });
    const response = await sendWebhook(t, payload);
    // Should return 200 (not 5xx) — handled gracefully
    expect(response.status).toBe(200);
  });

  it("duplicate webhook is idempotent (VAL-BILL-006)", async () => {
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t, { plan: "free" });

    const userIdStr = userId as string;
    const payload = buildWebhookPayload("subscription_created", {
      user_id: userIdStr,
    });

    // Send the same webhook twice
    await sendWebhook(t, payload);
    await sendWebhook(t, payload);

    // Should only have one plan_upgraded event (idempotent)
    const events = await t.run(async (ctx) => {
      return await ctx.db.query("events").collect();
    });
    const upgradeEvents = events.filter((e) => e.type === "plan_upgraded");
    expect(upgradeEvents).toHaveLength(1);

    // User should be Pro (not double-upgraded or anything weird)
    const user = await t.run(async (ctx) => ctx.db.get(userId));
    expect(user!.plan).toBe("pro");
  });
});

// ============================================================================
// Pro Entitlement: Artifact limits, expiry bypass, rate limits
// ============================================================================

describe("Pro entitlement enforcement", () => {
  it("Pro user bypasses artifact expiry — no expiresAt set (VAL-BILL-007)", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t, { plan: "pro" });

    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Pro artifact</h1>",
    });
    expect(response.status).toBe(201);
    const { id } = await response.json();

    const artifact = await t.run(async (ctx) => {
      return await ctx.db
        .query("artifacts")
        .withIndex("by_artifactId", (q) => q.eq("artifactId", id))
        .unique();
    });
    expect(artifact!.expiresAt).toBeUndefined();
  });

  it("Pro user has higher artifact limit (VAL-BILL-008)", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t, { plan: "pro" });

    // Seed more than free limit
    for (let i = 0; i < FREE_TIER_ARTIFACT_LIMIT; i++) {
      await seedArtifact(t, userId, {
        artifactId: `pro_limit_${i}`,
      });
    }

    // Pro user should be able to create one more beyond the free limit
    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Beyond free limit</h1>",
    });
    expect(response.status).toBe(201);
  });

  it("Pro user has higher rate limit than free (VAL-BILL-018)", async () => {
    const t = convexTest(schema, modules);
    const { apiKey: freeKey } = await seedUser(t, { plan: "free" });
    const { apiKey: proKey } = await seedUser2(t, { plan: "pro" });

    // Exhaust free tier rate limit (60 req/min)
    for (let i = 0; i < 60; i++) {
      await t.fetch("/v1/artifacts", {
        method: "GET",
        headers: { Authorization: `Bearer ${freeKey}` },
      });
    }

    // Free user should be rate limited
    const freeLimited = await t.fetch("/v1/artifacts", {
      method: "GET",
      headers: { Authorization: `Bearer ${freeKey}` },
    });
    expect(freeLimited.status).toBe(429);

    // Pro user at 60 requests should still have capacity (120 req/min)
    for (let i = 0; i < 60; i++) {
      await t.fetch("/v1/artifacts", {
        method: "GET",
        headers: { Authorization: `Bearer ${proKey}` },
      });
    }

    const proNotLimited = await t.fetch("/v1/artifacts", {
      method: "GET",
      headers: { Authorization: `Bearer ${proKey}` },
    });
    expect(proNotLimited.status).toBe(200);
  });

  it("upgrade immediately allows artifact creation past free limit (VAL-BILL-010, VAL-CROSS-004)", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t, { plan: "free" });

    // Seed free limit artifacts
    for (let i = 0; i < FREE_TIER_ARTIFACT_LIMIT; i++) {
      await seedArtifact(t, userId, {
        artifactId: `before_upgrade_${i}`,
        expiresAt: Date.now() + FREE_TIER_TTL_MS,
      });
    }

    // Verify blocked
    const blocked = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Blocked</h1>",
    });
    expect(blocked.status).toBe(403);

    // Simulate upgrade via webhook
    const userIdStr = userId as string;
    const payload = buildWebhookPayload("subscription_created", {
      user_id: userIdStr,
    });
    await sendWebhook(t, payload);

    // Now should be able to create (Pro plan)
    const allowed = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>After upgrade</h1>",
    });
    expect(allowed.status).toBe(201);
  });

  it("downgrade flow end-to-end (VAL-CROSS-012)", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t, {
      plan: "pro",
      lemonSqueezyCustomerId: "67890",
    });

    // Pro user creates >3 artifacts
    for (let i = 0; i < 5; i++) {
      await seedArtifact(t, userId, {
        artifactId: `e2e_art_${i}`,
      });
    }

    const userIdStr = userId as string;
    const payload = buildWebhookPayload(
      "subscription_expired",
      { user_id: userIdStr },
      { status: "expired" },
    );
    await sendWebhook(t, payload);

    // Verify user is free
    const user = await t.run(async (ctx) => ctx.db.get(userId));
    expect(user!.plan).toBe("free");

    // Verify can't create new artifacts (>3 active)
    const response = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Blocked after downgrade</h1>",
    });
    expect(response.status).toBe(403);

    // Delete enough to get under limit, then create
    await t.fetch(`/v1/artifacts/e2e_art_0`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    await t.fetch(`/v1/artifacts/e2e_art_1`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    await t.fetch(`/v1/artifacts/e2e_art_2`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    // Now should be under free limit (2 active) and able to create
    const allowed = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>Back under limit</h1>",
    });
    expect(allowed.status).toBe(201);
  });
});
