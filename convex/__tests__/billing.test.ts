import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import stripeComponentSchema from "../../node_modules/@convex-dev/stripe/src/component/schema";
import { hashApiKey } from "../_lib/apiKeyUtils";
import { FREE_TIER_ARTIFACT_LIMIT, FREE_TIER_TTL_MS } from "../artifacts";
import { api, components, internal } from "../_generated/api";
import schema from "../schema";
import { modules } from "./test.setup";

const apiAny = api as Record<string, any>;
const componentsAny = components as Record<string, any>;
const internalAny = internal as Record<string, any>;

const stripeClientMocks = vi.hoisted(() => ({
  getOrCreateCustomer: vi.fn(),
  createCheckoutSession: vi.fn(),
  createCustomerPortalSession: vi.fn(),
}));

vi.mock("@convex-dev/stripe", async () => {
  const actual = await vi.importActual<typeof import("@convex-dev/stripe")>(
    "@convex-dev/stripe",
  );

  class MockStripeSubscriptions {
    getOrCreateCustomer = stripeClientMocks.getOrCreateCustomer;
    createCheckoutSession = stripeClientMocks.createCheckoutSession;
    createCustomerPortalSession = stripeClientMocks.createCustomerPortalSession;
  }

  return {
    ...actual,
    StripeSubscriptions: MockStripeSubscriptions,
    default: MockStripeSubscriptions,
  };
});

const stripeComponentModules = import.meta.glob(
  "../../node_modules/@convex-dev/stripe/src/component/**/*.ts",
);

const STRIPE_WEBHOOK_SECRET = "test-webhook-secret";
const STRIPE_SECRET_KEY = "test-stripe-secret";
const STRIPE_PRO_PRICE_ID = "price_test_pro";
const APP_URL = "http://localhost:3001";

function createBillingTest() {
  const t = convexTest(schema, modules);
  t.registerComponent("stripe", stripeComponentSchema, stripeComponentModules);
  return t;
}

async function seedUser(
  t: ReturnType<typeof createBillingTest>,
  opts?: {
    plan?: "free" | "pro";
    email?: string;
    apiKeyChar?: string;
  },
) {
  const plan = opts?.plan ?? "free";
  const email = opts?.email ?? "test@example.com";
  const apiKeyChar = opts?.apiKeyChar ?? "a";
  const apiKey = `artifact_${apiKeyChar.repeat(64)}`;
  const apiKeyHash = await hashApiKey(apiKey);
  const tokenIdentifier = `https://github.com/login/oauth|${email}`;

  const userId = await t.run(async (ctx) =>
    ctx.db.insert("users", {
      tokenIdentifier,
      email,
      apiKeyHash,
      plan,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }),
  );

  return { userId, apiKey, apiKeyHash, tokenIdentifier, email };
}

async function seedArtifact(
  t: ReturnType<typeof createBillingTest>,
  userId: any,
  opts?: {
    artifactId?: string;
    html?: string;
    expiresAt?: number;
    deletedAt?: number;
  },
) {
  const artifactId = opts?.artifactId ?? `art-${Math.random().toString(36).slice(2, 10)}`;
  const html = opts?.html ?? "<h1>Hello</h1>";

  const storageId = await t.run(async (ctx) =>
    ctx.storage.store(new Blob([html], { type: "text/html" })),
  );

  const docId = await t.run(async (ctx) =>
    ctx.db.insert("artifacts", {
      artifactId,
      ownerId: userId,
      storageId,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      expiresAt: opts?.expiresAt,
      deletedAt: opts?.deletedAt,
      viewCount: 0,
    }),
  );

  return { artifactId, storageId, docId };
}

function buildSubscriptionEvent(args: {
  eventId?: string;
  type: "customer.subscription.created" | "customer.subscription.updated" | "customer.subscription.deleted";
  customerId?: string;
  subscriptionId?: string;
  userId?: string;
  status?: string;
  cancelAtPeriodEnd?: boolean;
  currentPeriodEnd?: number;
  priceId?: string;
}) {
  const currentPeriodEnd =
    args.currentPeriodEnd ?? Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30;

  return {
    id: args.eventId ?? `evt_${Math.random().toString(36).slice(2, 10)}`,
    object: "event",
    api_version: "2025-02-24.acacia",
    created: Math.floor(Date.now() / 1000),
    livemode: false,
    pending_webhooks: 1,
    request: { id: null, idempotency_key: null },
    type: args.type,
    data: {
      object: {
        id: args.subscriptionId ?? "sub_test_123",
        object: "subscription",
        customer: args.customerId ?? "cus_test_123",
        status:
          args.status ??
          (args.type === "customer.subscription.deleted" ? "canceled" : "active"),
        cancel_at_period_end: args.cancelAtPeriodEnd ?? false,
        cancel_at: args.cancelAtPeriodEnd ? currentPeriodEnd : null,
        metadata: args.userId ? { userId: args.userId } : {},
        items: {
          object: "list",
          data: [
            {
              id: "si_test_123",
              object: "subscription_item",
              quantity: 1,
              current_period_end: currentPeriodEnd,
              price: {
                id: args.priceId ?? STRIPE_PRO_PRICE_ID,
                object: "price",
              },
            },
          ],
        },
      },
    },
  };
}

function buildUnknownEvent() {
  return {
    id: "evt_unknown_123",
    object: "event",
    api_version: "2025-02-24.acacia",
    created: Math.floor(Date.now() / 1000),
    livemode: false,
    pending_webhooks: 1,
    request: { id: null, idempotency_key: null },
    type: "product.created",
    data: {
      object: {
        id: "prod_123",
        object: "product",
        metadata: {},
      },
    },
  };
}

async function computeStripeSignature(
  payload: string,
  secret: string,
  timestamp = Math.floor(Date.now() / 1000),
) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signedPayload = `${timestamp}.${payload}`;
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(signedPayload),
  );
  const hex = Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `t=${timestamp},v1=${hex}`;
}

async function sendWebhook(
  t: ReturnType<typeof createBillingTest>,
  event: Record<string, unknown>,
  signature?: string,
) {
  const body = JSON.stringify(event);
  const stripeSignature =
    signature ?? (await computeStripeSignature(body, STRIPE_WEBHOOK_SECRET));

  const previousStripeSecretKey = process.env.STRIPE_SECRET_KEY;
  const previousStripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  process.env.STRIPE_SECRET_KEY = STRIPE_SECRET_KEY;
  process.env.STRIPE_WEBHOOK_SECRET = STRIPE_WEBHOOK_SECRET;

  try {
    return await t.fetch("/stripe/webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Stripe-Signature": stripeSignature,
      },
      body,
    });
  } finally {
    if (previousStripeSecretKey === undefined) {
      delete process.env.STRIPE_SECRET_KEY;
    } else {
      process.env.STRIPE_SECRET_KEY = previousStripeSecretKey;
    }

    if (previousStripeWebhookSecret === undefined) {
      delete process.env.STRIPE_WEBHOOK_SECRET;
    } else {
      process.env.STRIPE_WEBHOOK_SECRET = previousStripeWebhookSecret;
    }
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.STRIPE_SECRET_KEY = STRIPE_SECRET_KEY;
  process.env.STRIPE_WEBHOOK_SECRET = STRIPE_WEBHOOK_SECRET;
  process.env.STRIPE_PRO_PRICE_ID = STRIPE_PRO_PRICE_ID;
  process.env.NEXT_PUBLIC_APP_URL = APP_URL;
  process.env.CONVEX_SITE_URL = "https://helpful-cobra-361.convex.site";

  stripeClientMocks.getOrCreateCustomer.mockResolvedValue({
    customerId: "cus_test_123",
    isNew: true,
  });
  stripeClientMocks.createCheckoutSession.mockResolvedValue({
    sessionId: "cs_test_123",
    url: "https://checkout.stripe.com/c/pay/cs_test_123",
  });
  stripeClientMocks.createCustomerPortalSession.mockResolvedValue({
    url: "https://billing.stripe.com/p/session/test_123",
  });
});

afterEach(() => {
  delete process.env.STRIPE_PRO_PRICE_ID;
  delete process.env.NEXT_PUBLIC_APP_URL;
  delete process.env.CONVEX_SITE_URL;
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_WEBHOOK_SECRET;
});

describe("Stripe checkout and billing portal actions", () => {
  it("keeps checkout disabled with a clear setup error when Stripe billing is not configured", async () => {
    const t = createBillingTest();
    const { userId } = await seedUser(t);
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
    delete process.env.STRIPE_PRO_PRICE_ID;

    await expect(
      t.action(internalAny.billingActions.createCheckoutUrl, { userId }),
    ).rejects.toThrow(
      /billing is not configured.*STRIPE_SECRET_KEY.*STRIPE_WEBHOOK_SECRET.*STRIPE_PRO_PRICE_ID/i,
    );
    expect(stripeClientMocks.getOrCreateCustomer).not.toHaveBeenCalled();
    expect(stripeClientMocks.createCheckoutSession).not.toHaveBeenCalled();
  });

  it("creates a Stripe Checkout session with user metadata and email context (VAL-BILL-001)", async () => {
    const t = createBillingTest();
    const { userId, email } = await seedUser(t);

    const checkoutUrl = await t.action(internalAny.billingActions.createCheckoutUrl, {
      userId,
    });

    expect(checkoutUrl).toBe("https://checkout.stripe.com/c/pay/cs_test_123");
    expect(stripeClientMocks.getOrCreateCustomer).toHaveBeenCalledTimes(1);
    expect(stripeClientMocks.getOrCreateCustomer.mock.calls[0][1]).toEqual({
      userId: String(userId),
      email,
      name: email,
    });
    expect(stripeClientMocks.createCheckoutSession.mock.calls[0][1]).toEqual({
      priceId: STRIPE_PRO_PRICE_ID,
      customerId: "cus_test_123",
      mode: "subscription",
      successUrl: `${APP_URL}/dashboard?upgraded=true`,
      cancelUrl: `${APP_URL}/dashboard?billingCanceled=true`,
      metadata: {
        userId: String(userId),
        userEmail: email,
      },
      subscriptionMetadata: {
        userId: String(userId),
        userEmail: email,
      },
    });
  });

  it("rejects checkout for already-Pro users (VAL-BILL-013)", async () => {
    const t = createBillingTest();
    const { userId } = await seedUser(t, { plan: "pro" });

    await expect(
      t.action(internalAny.billingActions.createCheckoutUrl, { userId }),
    ).rejects.toThrow(/already on pro/i);
  });

  it("creates a fresh on-demand billing portal session for Pro users", async () => {
    const t = createBillingTest();
    const { userId, tokenIdentifier, email } = await seedUser(t, { plan: "pro" });
    const asUser = t.withIdentity({
      issuer: "https://github.com/login/oauth",
      subject: `${userId}|session_123`,
      tokenIdentifier,
      email,
      name: email,
    });

    stripeClientMocks.createCustomerPortalSession
      .mockResolvedValueOnce({ url: "https://billing.stripe.com/p/session/one" })
      .mockResolvedValueOnce({ url: "https://billing.stripe.com/p/session/two" });

    const first = await asUser.action(
      apiAny.dashboardActions.createBillingPortalSession,
      {},
    );
    const second = await asUser.action(
      apiAny.dashboardActions.createBillingPortalSession,
      {},
    );

    expect(first).toBe("https://billing.stripe.com/p/session/one");
    expect(second).toBe("https://billing.stripe.com/p/session/two");
    expect(stripeClientMocks.createCustomerPortalSession).toHaveBeenCalledTimes(2);
    expect(stripeClientMocks.createCustomerPortalSession.mock.calls[0][1]).toEqual({
      customerId: "cus_test_123",
      returnUrl: `${APP_URL}/dashboard`,
    });
  });

  it("prefers the webhook-linked Stripe customer when a Pro user opens billing portal after webhook upgrade", async () => {
    const t = createBillingTest();
    const { userId, tokenIdentifier, email } = await seedUser(t, {
      plan: "free",
      email: "portal@example.com",
    });
    const asUser = t.withIdentity({
      issuer: "https://github.com/login/oauth",
      subject: `${userId}|session_123`,
      tokenIdentifier,
      email,
      name: email,
    });
    const userIdString = String(userId);

    await t.mutation(componentsAny.stripe.public.createOrUpdateCustomer, {
      stripeCustomerId: "cus_stale_portal",
      email,
      name: email,
      metadata: { userId: userIdString },
    });

    const webhookResponse = await sendWebhook(
      t,
      buildSubscriptionEvent({
        eventId: "evt_portal_customer_reconcile",
        type: "customer.subscription.created",
        userId: userIdString,
        customerId: "cus_live_portal",
        subscriptionId: "sub_live_portal",
      }),
    );

    expect(webhookResponse.status).toBe(200);

    stripeClientMocks.getOrCreateCustomer.mockResolvedValue({
      customerId: "cus_stale_portal",
      isNew: false,
    });
    stripeClientMocks.createCustomerPortalSession.mockResolvedValue({
      url: "https://billing.stripe.com/p/session/reconciled",
    });

    const portalUrl = await asUser.action(
      apiAny.dashboardActions.createBillingPortalSession,
      {},
    );

    expect(portalUrl).toBe(
      "https://billing.stripe.com/p/session/reconciled",
    );
    expect(stripeClientMocks.getOrCreateCustomer).not.toHaveBeenCalled();
    expect(stripeClientMocks.createCustomerPortalSession).toHaveBeenCalledWith(
      expect.anything(),
      {
        customerId: "cus_live_portal",
        returnUrl: `${APP_URL}/dashboard`,
      },
    );
  });
});

describe("Stripe webhook verification and syncing", () => {
  it("rejects missing Stripe-Signature headers (VAL-BILL-005)", async () => {
    const t = createBillingTest();
    process.env.STRIPE_SECRET_KEY = STRIPE_SECRET_KEY;
    process.env.STRIPE_WEBHOOK_SECRET = STRIPE_WEBHOOK_SECRET;

    try {
      const response = await t.fetch("/stripe/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildSubscriptionEvent({ type: "customer.subscription.created" })),
      });

      expect(response.status).toBe(400);
    } finally {
      delete process.env.STRIPE_SECRET_KEY;
      delete process.env.STRIPE_WEBHOOK_SECRET;
    }
  });

  it("rejects invalid Stripe-Signature headers (VAL-BILL-005)", async () => {
    const t = createBillingTest();
    const response = await sendWebhook(
      t,
      buildSubscriptionEvent({ type: "customer.subscription.created" }),
      "t=123,v1=invalid",
    );

    expect(response.status).toBe(400);
  });

  it("upgrades to Pro, stores Stripe IDs in component tables, emits plan_upgraded, and clears expiresAt (VAL-BILL-002, VAL-BILL-010)", async () => {
    const t = createBillingTest();
    const { userId } = await seedUser(t, { plan: "free" });
    const userIdString = String(userId);
    const { docId: artifactA } = await seedArtifact(t, userId, {
      artifactId: "upgrade-a",
      expiresAt: Date.now() + FREE_TIER_TTL_MS,
    });
    const { docId: artifactB } = await seedArtifact(t, userId, {
      artifactId: "upgrade-b",
      expiresAt: Date.now() + FREE_TIER_TTL_MS,
    });

    const response = await sendWebhook(
      t,
      buildSubscriptionEvent({
        eventId: "evt_upgrade_123",
        type: "customer.subscription.created",
        userId: userIdString,
      }),
    );

    expect(response.status).toBe(200);

    const user = await t.run(async (ctx) => ctx.db.get(userId));
    const customer = await t.query(componentsAny.stripe.public.getCustomerByUserId, {
      userId: userIdString,
    });
    const subscription = await t.query(componentsAny.stripe.public.getSubscription, {
      stripeSubscriptionId: "sub_test_123",
    });
    const events = await t.run(async (ctx) => ctx.db.query("events").collect());
    const updatedA = await t.run(async (ctx) => ctx.db.get(artifactA));
    const updatedB = await t.run(async (ctx) => ctx.db.get(artifactB));

    expect(user?.plan).toBe("pro");
    expect(customer).toMatchObject({
      stripeCustomerId: "cus_test_123",
      userId: userIdString,
    });
    expect(subscription).toMatchObject({
      stripeSubscriptionId: "sub_test_123",
      stripeCustomerId: "cus_test_123",
      userId: userIdString,
      priceId: STRIPE_PRO_PRICE_ID,
    });
    expect(events.filter((event) => event.type === "plan_upgraded")).toHaveLength(1);
    expect(updatedA?.expiresAt).toBeUndefined();
    expect(updatedB?.expiresAt).toBeUndefined();
  });

  it("clears expiresAt across multiple artifact batches before Stripe upgrade success is reported", async () => {
    const t = createBillingTest();
    const { userId } = await seedUser(t, { plan: "free" });
    const userIdString = String(userId);
    const totalArtifacts = 205;
    const futureExpiry = Date.now() + FREE_TIER_TTL_MS;

    for (let i = 0; i < totalArtifacts; i++) {
      await seedArtifact(t, userId, {
        artifactId: `upgrade-batch-${i}`,
        expiresAt: futureExpiry,
      });
    }

    const response = await sendWebhook(
      t,
      buildSubscriptionEvent({
        eventId: "evt_upgrade_multi_batch",
        type: "customer.subscription.created",
        userId: userIdString,
      }),
    );

    expect(response.status).toBe(200);

    const user = await t.run(async (ctx) => ctx.db.get(userId));
    const artifacts = await t.run(async (ctx) =>
      ctx.db
        .query("artifacts")
        .withIndex("by_ownerId", (q) => q.eq("ownerId", userId))
        .collect(),
    );

    expect(user?.plan).toBe("pro");
    expect(artifacts).toHaveLength(totalArtifacts);
    expect(artifacts.every((artifact) => artifact.deletedAt || artifact.expiresAt === undefined)).toBe(true);
  });

  it("keeps Pro access during cancel-at-period-end grace windows (VAL-BILL-003, VAL-BILL-017)", async () => {
    const t = createBillingTest();
    const { userId } = await seedUser(t, { plan: "free" });
    const userIdString = String(userId);

    await sendWebhook(
      t,
      buildSubscriptionEvent({
        eventId: "evt_created_before_grace",
        type: "customer.subscription.created",
        userId: userIdString,
      }),
    );

    const response = await sendWebhook(
      t,
      buildSubscriptionEvent({
        eventId: "evt_updated_grace",
        type: "customer.subscription.updated",
        userId: userIdString,
        status: "active",
        cancelAtPeriodEnd: true,
      }),
    );

    expect(response.status).toBe(200);

    const user = await t.run(async (ctx) => ctx.db.get(userId));
    const subscription = await t.query(componentsAny.stripe.public.getSubscription, {
      stripeSubscriptionId: "sub_test_123",
    });

    expect(user?.plan).toBe("pro");
    expect(subscription).toMatchObject({
      cancelAtPeriodEnd: true,
      status: "active",
    });
  });

  it("downgrades to free, reapplies expiresAt, and re-enforces free limits on customer.subscription.deleted (VAL-BILL-004, VAL-BILL-009, VAL-BILL-016)", async () => {
    const t = createBillingTest();
    const { userId, apiKey } = await seedUser(t, { plan: "free" });
    const userIdString = String(userId);

    await sendWebhook(
      t,
      buildSubscriptionEvent({
        eventId: "evt_create_before_delete",
        type: "customer.subscription.created",
        userId: userIdString,
      }),
    );

    for (let i = 0; i < 5; i++) {
      await seedArtifact(t, userId, { artifactId: `downgrade-${i}` });
    }

    const beforeDowngrade = Date.now();
    const response = await sendWebhook(
      t,
      buildSubscriptionEvent({
        eventId: "evt_deleted_123",
        type: "customer.subscription.deleted",
        userId: userIdString,
      }),
    );

    expect(response.status).toBe(200);

    const user = await t.run(async (ctx) => ctx.db.get(userId));
    const artifacts = await t.run(async (ctx) =>
      ctx.db
        .query("artifacts")
        .withIndex("by_ownerId", (q) => q.eq("ownerId", userId))
        .collect(),
    );
    const blocked = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>blocked after downgrade</h1>",
    });

    expect(user?.plan).toBe("free");
    expect(artifacts.every((artifact) => (artifact.deletedAt ? true : artifact.expiresAt !== undefined))).toBe(true);
    expect(
      artifacts.every((artifact) =>
        artifact.deletedAt || (artifact.expiresAt ?? 0) >= beforeDowngrade + FREE_TIER_TTL_MS - 1000,
      ),
    ).toBe(true);
    expect(blocked.status).toBe(402);
  });

  it("treats duplicate Stripe deliveries idempotently (VAL-BILL-006)", async () => {
    const t = createBillingTest();
    const { userId } = await seedUser(t, { plan: "free" });
    const userIdString = String(userId);
    const event = buildSubscriptionEvent({
      eventId: "evt_duplicate_123",
      type: "customer.subscription.created",
      userId: userIdString,
    });

    await sendWebhook(t, event);
    await sendWebhook(t, event);

    const events = await t.run(async (ctx) => ctx.db.query("events").collect());
    const markers = await t.run(async (ctx) => ctx.db.query("stripeWebhookEvents").collect());

    expect(events.filter((entry) => entry.type === "plan_upgraded")).toHaveLength(1);
    expect(markers.filter((entry) => entry.eventId === "evt_duplicate_123")).toHaveLength(1);
  });

  it("ignores unknown Stripe events safely (VAL-BILL-014)", async () => {
    const t = createBillingTest();

    const response = await sendWebhook(t, buildUnknownEvent());

    expect(response.status).toBe(200);
  });

  it("handles unmatched Stripe customers gracefully (VAL-BILL-015)", async () => {
    const t = createBillingTest();

    const response = await sendWebhook(
      t,
      buildSubscriptionEvent({
        eventId: "evt_unmatched_123",
        type: "customer.subscription.created",
      }),
    );

    const users = await t.run(async (ctx) => ctx.db.query("users").collect());

    expect(response.status).toBe(200);
    expect(users).toHaveLength(0);
  });
});

describe("Stripe-backed entitlement enforcement", () => {
  it("lets a just-upgraded user create beyond the free quota immediately (VAL-BILL-008, VAL-BILL-010, VAL-CROSS-004)", async () => {
    const t = createBillingTest();
    const { userId, apiKey } = await seedUser(t, { plan: "free" });
    const userIdString = String(userId);

    for (let i = 0; i < FREE_TIER_ARTIFACT_LIMIT; i++) {
      await seedArtifact(t, userId, {
        artifactId: `before-upgrade-${i}`,
        expiresAt: Date.now() + FREE_TIER_TTL_MS,
      });
    }

    const blocked = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>blocked</h1>",
    });
    expect(blocked.status).toBe(402);

    await sendWebhook(
      t,
      buildSubscriptionEvent({
        eventId: "evt_upgrade_now",
        type: "customer.subscription.created",
        userId: userIdString,
      }),
    );

    const allowed = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>allowed</h1>",
    });
    expect(allowed.status).toBe(201);

    const created = await allowed.json();
    const artifact = await t.run(async (ctx) =>
      ctx.db
        .query("artifacts")
        .withIndex("by_artifactId", (q) => q.eq("artifactId", created.id))
        .unique(),
    );
    expect(artifact?.expiresAt).toBeUndefined();
  });

  it("gives Stripe-upgraded Pro users a higher API-key rate limit than free users (VAL-BILL-018)", async () => {
    const t = createBillingTest();
    const { apiKey: freeKey } = await seedUser(t, { plan: "free", apiKeyChar: "a" });
    const { userId: proUserId, apiKey: proKey } = await seedUser(t, {
      plan: "free",
      apiKeyChar: "b",
      email: "pro@example.com",
    });

    await sendWebhook(
      t,
      buildSubscriptionEvent({
        eventId: "evt_rate_limit_upgrade",
        type: "customer.subscription.created",
        userId: String(proUserId),
        subscriptionId: "sub_rate_limit_upgrade",
        customerId: "cus_rate_limit_upgrade",
      }),
    );

    for (let i = 0; i < 60; i++) {
      await t.fetch("/v1/artifacts", {
        method: "GET",
        headers: { Authorization: `Bearer ${freeKey}` },
      });
      await t.fetch("/v1/artifacts", {
        method: "GET",
        headers: { Authorization: `Bearer ${proKey}` },
      });
    }

    const freeLimited = await t.fetch("/v1/artifacts", {
      method: "GET",
      headers: { Authorization: `Bearer ${freeKey}` },
    });
    const proNotLimited = await t.fetch("/v1/artifacts", {
      method: "GET",
      headers: { Authorization: `Bearer ${proKey}` },
    });

    expect(freeLimited.status).toBe(429);
    expect(proNotLimited.status).toBe(200);
  });

  it("handles the full downgrade flow end-to-end (VAL-CROSS-012)", async () => {
    const t = createBillingTest();
    const { userId, apiKey } = await seedUser(t, { plan: "free" });
    const userIdString = String(userId);

    await sendWebhook(
      t,
      buildSubscriptionEvent({
        eventId: "evt_cross_created",
        type: "customer.subscription.created",
        userId: userIdString,
        subscriptionId: "sub_cross_flow",
        customerId: "cus_cross_flow",
      }),
    );
    await sendWebhook(
      t,
      buildSubscriptionEvent({
        eventId: "evt_cross_grace",
        type: "customer.subscription.updated",
        userId: userIdString,
        subscriptionId: "sub_cross_flow",
        customerId: "cus_cross_flow",
        status: "active",
        cancelAtPeriodEnd: true,
      }),
    );

    for (let i = 0; i < 5; i++) {
      await seedArtifact(t, userId, { artifactId: `cross-artifact-${i}` });
    }

    let user = await t.run(async (ctx) => ctx.db.get(userId));
    expect(user?.plan).toBe("pro");

    await sendWebhook(
      t,
      buildSubscriptionEvent({
        eventId: "evt_cross_deleted",
        type: "customer.subscription.deleted",
        userId: userIdString,
        subscriptionId: "sub_cross_flow",
        customerId: "cus_cross_flow",
      }),
    );

    user = await t.run(async (ctx) => ctx.db.get(userId));
    expect(user?.plan).toBe("free");

    const blocked = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>still blocked</h1>",
    });
    expect(blocked.status).toBe(402);

    await t.fetch("/v1/artifacts/cross-artifact-0", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    await t.fetch("/v1/artifacts/cross-artifact-1", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    await t.fetch("/v1/artifacts/cross-artifact-2", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    const allowed = await t.fetch("/v1/artifacts", {
      method: "POST",
      headers: {
        "Content-Type": "text/html",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "<h1>allowed again</h1>",
    });

    expect(allowed.status).toBe(201);
  });
});
