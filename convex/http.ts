import { registerRoutes } from "@convex-dev/stripe";
import { Hono } from "hono";
import type { GenericActionCtx, GenericDataModel } from "convex/server";
import { HonoWithConvex, HttpRouterWithHono } from "convex-helpers/server/hono";
import type { ActionCtx } from "./_generated/server";
import { components, internal } from "./_generated/api";
import { auth } from "./auth";
import { hashApiKey } from "./apiKeyUtils";
import {
  generateArtifactId,
  MAX_PAYLOAD_SIZE,
  FREE_TIER_TTL_MS,
} from "./artifacts";
import { validateSpec, renderSpec } from "./jsonRender";
import { mapStripeSubscriptionToPlan } from "./billing";
import type { Context } from "hono";
import type { Id } from "./_generated/dataModel";
import type Stripe from "stripe";

/** Helper: build a 429 JSON response with Retry-After header */
function rateLimitResponse(retryAfterMs: number): Response {
  const retryAfterSecs = Math.ceil(
    Math.max(0, retryAfterMs - Date.now()) / 1000,
  );
  return new Response(
    JSON.stringify({ error: "Rate limit exceeded. Try again later." }),
    {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(Math.max(1, retryAfterSecs)),
      },
    },
  );
}

type AppContext = Context<{
  Bindings: {
    [Name in keyof ActionCtx]: ActionCtx[Name];
  };
}>;

const app: HonoWithConvex<ActionCtx> = new Hono();
const stripeComponent = (components as Record<string, any>).stripe;
type StripeWebhookCtx = Pick<
  GenericActionCtx<GenericDataModel>,
  "runQuery" | "runMutation"
>;

// --- CORS Middleware for /v1/* routes ---
app.use("/v1/*", async (c, next) => {
  await next();
  c.res.headers.set("Access-Control-Allow-Origin", "*");
  c.res.headers.set(
    "Access-Control-Allow-Methods",
    "GET, POST, PUT, DELETE, OPTIONS",
  );
  c.res.headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization",
  );
});

app.options("/v1/*", (c) => {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400",
    },
  });
});

// --- Helper: JSON error response ---
function jsonError(c: AppContext, status: number, message: string) {
  return c.json({ error: message }, status as Parameters<typeof c.json>[1]);
}

/** Check whether the Content-Type is text/html. */
function isHtmlContentType(ct: string | undefined): boolean {
  return !!ct && ct.toLowerCase().startsWith("text/html");
}

/** Check whether the Content-Type is application/json. */
function isJsonContentType(ct: string | undefined): boolean {
  return !!ct && ct.toLowerCase().startsWith("application/json");
}

/**
 * Resolve the request body to an HTML ArrayBuffer.
 * - text/html  → pass through
 * - application/json → validate as json-render spec, render to HTML
 *
 * Returns { html: ArrayBuffer } on success or { error: Response } on failure.
 */
async function resolveHtmlBody(
  c: AppContext,
): Promise<{ html: ArrayBuffer } | { error: ReturnType<typeof jsonError> }> {
  const contentType = c.req.header("Content-Type");

  if (isHtmlContentType(contentType)) {
    const body = await c.req.arrayBuffer();
    if (!body || body.byteLength === 0) {
      return { error: jsonError(c, 400, "Request body must not be empty") };
    }
    if (body.byteLength > MAX_PAYLOAD_SIZE) {
      return {
        error: jsonError(
          c,
          413,
          `Payload too large. Maximum size is ${MAX_PAYLOAD_SIZE} bytes`,
        ),
      };
    }
    return { html: body };
  }

  if (isJsonContentType(contentType)) {
    // Read raw text first (so we can give good parse errors)
    const rawText = await c.req.text();
    if (!rawText || rawText.trim().length === 0) {
      return { error: jsonError(c, 400, "Request body must not be empty") };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return { error: jsonError(c, 400, "Invalid JSON body") };
    }

    // Validate + render
    let htmlString: string;
    try {
      const spec = validateSpec(parsed);
      htmlString = renderSpec(spec);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Invalid spec";
      return { error: jsonError(c, 400, msg) };
    }

    // Enforce size limit on the *rendered* HTML
    const encoder = new TextEncoder();
    const htmlBytes = encoder.encode(htmlString);
    if (htmlBytes.byteLength > MAX_PAYLOAD_SIZE) {
      return {
        error: jsonError(
          c,
          413,
          `Payload too large. Maximum size is ${MAX_PAYLOAD_SIZE} bytes`,
        ),
      };
    }
    return { html: htmlBytes.buffer as ArrayBuffer };
  }

  return {
    error: jsonError(c, 415, "Content-Type must be text/html or application/json"),
  };
}

// --- Helper: Authenticate Bearer token ---
async function authenticateBearer(
  c: AppContext,
): Promise<{
  userId: Id<"users">;
  plan: string;
  apiKeyHash: string;
} | null> {
  const authHeader = c.req.header("Authorization");
  if (!authHeader) {
    return null;
  }

  if (!authHeader.startsWith("Bearer ")) {
    return null;
  }

  const token = authHeader.slice(7);
  if (!token) {
    return null;
  }

  const apiKeyHash = await hashApiKey(token);
  const user = await c.env.runQuery(internal.users.getUserByApiKeyHash, {
    apiKeyHash,
  });

  if (!user) {
    return null;
  }

  return { userId: user._id, plan: user.plan ?? "free", apiKeyHash };
}

// --- Helper: Check per-API-key rate limit (returns 429 Response or null) ---
async function checkApiKeyRateLimit(
  c: AppContext,
  apiKeyHash: string,
  plan: string,
): Promise<Response | null> {
  const result = await c.env.runMutation(
    internal.rateLimit.consumeApiKeyRateLimit,
    { apiKeyHash, plan },
  );
  if (!result.ok) {
    return rateLimitResponse(result.retryAfter!);
  }
  return null;
}

// --- Helper: Check if error is a quota exceeded ConvexError ---
function isQuotaExceededError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  // ConvexError may not always pass instanceof checks across module boundaries.
  // Check for the data property which contains the error details.
  const errWithData = error as Error & { data?: unknown };
  if (errWithData.data === undefined) {
    return false;
  }
  // data may be an object or a serialized JSON string
  let data = errWithData.data;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      return false;
    }
  }
  if (typeof data === "object" && data !== null && "code" in data) {
    return (data as { code: string }).code === "QUOTA_EXCEEDED";
  }
  return false;
}

// --- Constant: standard 404 response for artifact serving ---
const ARTIFACT_NOT_FOUND_BODY = "Not Found";
const ARTIFACT_NOT_FOUND_CONTENT_TYPE = "text/plain; charset=utf-8";

// --- GET /a/:id — Public artifact serving ---
app.get("/a/:id", async (c: AppContext) => {
  // Check per-IP rate limit (use X-Forwarded-For or fallback to "unknown")
  // Wrapped in try/catch: any error from the rate-limit mutation gracefully returns 429.
  const ip =
    c.req.header("X-Forwarded-For")?.split(",")[0]?.trim() ||
    c.req.header("X-Real-IP") ||
    "unknown";
  try {
    const ipRateResult = await c.env.runMutation(
      internal.rateLimit.consumeIpRateLimit,
      { ip },
    );
    if (!ipRateResult.ok) {
      const retryAfterSecs = Math.ceil(
        Math.max(0, ipRateResult.retryAfter! - Date.now()) / 1000,
      );
      return new Response("Rate limit exceeded. Try again later.", {
        status: 429,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Retry-After": String(Math.max(1, retryAfterSecs)),
        },
      });
    }
  } catch {
    // If the rate-limit mutation throws (e.g., OCC conflict under burst load),
    // treat it as rate-limited rather than returning 500.
    return new Response("Rate limit exceeded. Try again later.", {
      status: 429,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Retry-After": "1",
      },
    });
  }

  const artifactId = c.req.param("id") as string;

  // Look up artifact
  const artifact = await c.env.runQuery(internal.artifacts.getByArtifactId, {
    artifactId,
  });

  // Return identical 404 for missing, expired, or deleted artifacts (no info leakage)
  if (!artifact) {
    return new Response(ARTIFACT_NOT_FOUND_BODY, {
      status: 404,
      headers: { "Content-Type": ARTIFACT_NOT_FOUND_CONTENT_TYPE },
    });
  }

  const now = Date.now();

  // Check if deleted (including admin takedown)
  if (artifact.deletedAt) {
    return new Response(ARTIFACT_NOT_FOUND_BODY, {
      status: 404,
      headers: { "Content-Type": ARTIFACT_NOT_FOUND_CONTENT_TYPE },
    });
  }

  // Check if expired
  if (artifact.expiresAt && artifact.expiresAt <= now) {
    return new Response(ARTIFACT_NOT_FOUND_BODY, {
      status: 404,
      headers: { "Content-Type": ARTIFACT_NOT_FOUND_CONTENT_TYPE },
    });
  }

  // Retrieve HTML blob from storage
  const blob = await c.env.storage.get(artifact.storageId);
  if (!blob) {
    return new Response(ARTIFACT_NOT_FOUND_BODY, {
      status: 404,
      headers: { "Content-Type": ARTIFACT_NOT_FOUND_CONTENT_TYPE },
    });
  }

  const htmlBytes = await blob.arrayBuffer();

  // Schedule non-blocking view tracking
  await c.env.scheduler.runAfter(0, internal.artifacts.recordView, {
    artifactId,
  });

  // Return HTML with security headers
  return new Response(htmlBytes, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy":
        "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src * data: blob:; font-src * data:; media-src * data: blob:; connect-src *",
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
});

// --- POST /v1/artifacts ---
app.post("/v1/artifacts", async (c: AppContext) => {
  // 1. Authenticate
  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Unauthorized");
  }

  // 1b. Check per-API-key rate limit
  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  // 2–4. Resolve body (text/html pass-through or application/json → render)
  const result = await resolveHtmlBody(c);
  if ("error" in result) return result.error;
  const body = result.html;

  // 5. Generate artifact ID
  const artifactId = generateArtifactId();

  // 6. Store HTML blob in file storage
  const blob = new Blob([body], { type: "text/html" });
  const storageId = await c.env.storage.store(blob);

  // 7. Compute expiresAt for free users
  const expiresAt =
    auth.plan === "free" ? Date.now() + FREE_TIER_TTL_MS : undefined;

  // 8. Create artifact record with transactional quota check.
  //    If the mutation fails (quota exceeded or other error), clean up the stored blob.
  let createError: unknown = null;
  try {
    await c.env.runMutation(internal.artifacts.createArtifact, {
      artifactId,
      ownerId: auth.userId,
      storageId,
      expiresAt,
      plan: auth.plan,
    });
  } catch (error: unknown) {
    createError = error;
  }

  if (createError !== null) {
    // Clean up the stored blob to prevent orphans
    await c.env.storage.delete(storageId);

    // Check if this is a quota exceeded error (ConvexError with QUOTA_EXCEEDED code)
    if (isQuotaExceededError(createError)) {
      // Emit paywall_hit event
      await c.env.runMutation(internal.events.trackEvent, {
        type: "paywall_hit",
        userId: auth.userId,
        timestamp: Date.now(),
      });
      return jsonError(
        c,
        402,
        "Free tier limit reached. Upgrade to Pro for more artifacts at https://www.my-site.io/",
      );
    }

    // Re-throw unknown errors
    throw createError;
  }

  // 9. Emit artifact_created event
  await c.env.runMutation(internal.events.trackEvent, {
    type: "artifact_created",
    userId: auth.userId,
    artifactId,
    timestamp: Date.now(),
  });

  // 10. Return success response
  const siteUrl = process.env.CONVEX_SITE_URL || "";
  const url = `${siteUrl}/a/${artifactId}`;

  return c.json({ id: artifactId, url }, 201);
});

// --- Helper: Check ConvexError code ---
function getConvexErrorCode(error: unknown): string | null {
  if (!(error instanceof Error)) {
    return null;
  }
  const errWithData = error as Error & { data?: unknown };
  if (errWithData.data === undefined) {
    return null;
  }
  let data = errWithData.data;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      return null;
    }
  }
  if (typeof data === "object" && data !== null && "code" in data) {
    return (data as { code: string }).code;
  }
  return null;
}

async function handleStripeSubscriptionWebhook(
  ctx: StripeWebhookCtx,
  event:
    | Stripe.CustomerSubscriptionCreatedEvent
    | Stripe.CustomerSubscriptionUpdatedEvent
    | Stripe.CustomerSubscriptionDeletedEvent,
) {
  const subscription = event.data.object;
  const storedSubscription = await ctx.runQuery(
    stripeComponent.public.getSubscription,
    {
      stripeSubscriptionId: subscription.id,
    },
  );

  const metadataUserId = subscription.metadata?.userId;
  const userId =
    storedSubscription?.userId ??
    (typeof metadataUserId === "string" ? metadataUserId : undefined);
  const stripeCustomerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : undefined;
  const user = userId
    ? await ctx.runQuery(internal.users.getUserById, {
        userId: userId as Id<"users">,
      })
    : null;

  if (userId && stripeCustomerId) {
    await ctx.runMutation(stripeComponent.public.createOrUpdateCustomer, {
      stripeCustomerId,
      email: user?.email,
      name: user?.email,
      metadata: { userId },
    });
  }

  const nextPlan =
    event.type === "customer.subscription.deleted"
      ? "free"
      : mapStripeSubscriptionToPlan(subscription.status);

  if (user && nextPlan === "pro" && user.plan === "free") {
    const existingEvent = await ctx.runQuery(
      internal.billing.getStripeWebhookEventByEventId,
      { eventId: event.id },
    );

    if (!existingEvent) {
      let cursor: string | null = null;

      while (true) {
        const result: { continueCursor: string; isDone: boolean } =
          await ctx.runMutation(
          internal.billing.batchClearExpiresAt,
          {
            userId: user._id,
            cursor,
            scheduleContinuation: false,
          },
        );

        if (result.isDone) {
          break;
        }

        cursor = result.continueCursor;
      }
    }

    await ctx.runMutation(internal.billing.finalizeStripeProUpgrade, {
      eventId: event.id,
      eventType: event.type,
      stripeCustomerId,
      stripeSubscriptionId: subscription.id,
      userId: user._id,
    });
    return;
  }

  await ctx.runMutation(internal.billing.syncStripeSubscription, {
    eventId: event.id,
    eventType: event.type,
    stripeCustomerId,
    stripeSubscriptionId: subscription.id,
    userId: userId as Id<"users"> | undefined,
    status: subscription.status,
  });
}

// --- PUT /v1/artifacts/:id — Update artifact HTML ---
app.put("/v1/artifacts/:id", async (c: AppContext) => {
  // 1. Authenticate
  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Unauthorized");
  }

  // 1b. Check per-API-key rate limit
  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  // 2–4. Resolve body (text/html pass-through or application/json → render)
  const result = await resolveHtmlBody(c);
  if ("error" in result) return result.error;
  const body = result.html;

  const artifactId = c.req.param("id") as string;

  // 5. Store new HTML blob in file storage
  const blob = new Blob([body], { type: "text/html" });
  const newStorageId = await c.env.storage.store(blob);

  // 6. Update artifact record (validates ownership and not-deleted in mutation)
  let updateError: unknown = null;
  try {
    await c.env.runMutation(internal.artifacts.updateArtifact, {
      artifactId,
      ownerId: auth.userId,
      newStorageId,
    });
  } catch (error: unknown) {
    updateError = error;
  }

  if (updateError !== null) {
    // Clean up the new blob if the mutation failed
    await c.env.storage.delete(newStorageId);

    const code = getConvexErrorCode(updateError);
    if (code === "NOT_FOUND") {
      return jsonError(c, 404, "Artifact not found");
    }
    if (code === "FORBIDDEN") {
      return jsonError(c, 403, "Forbidden");
    }
    throw updateError;
  }

  // 7. Emit artifact_updated event
  await c.env.runMutation(internal.events.trackEvent, {
    type: "artifact_updated",
    userId: auth.userId,
    artifactId,
    timestamp: Date.now(),
  });

  // 8. Return success response
  const siteUrl = process.env.CONVEX_SITE_URL || "";
  const url = `${siteUrl}/a/${artifactId}`;

  return c.json({ id: artifactId, url, updated: true }, 200);
});

// --- GET /v1/artifacts — List caller's artifacts ---
app.get("/v1/artifacts", async (c: AppContext) => {
  // 1. Authenticate
  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Unauthorized");
  }

  // 1b. Check per-API-key rate limit
  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  // 2. Query user's active artifacts
  const artifacts = await c.env.runQuery(internal.artifacts.listUserArtifacts, {
    ownerId: auth.userId,
  });

  // 3. Build response with public URLs
  const siteUrl = process.env.CONVEX_SITE_URL || "";
  const result = artifacts.map((a: (typeof artifacts)[number]) => ({
    id: a.artifactId,
    url: `${siteUrl}/a/${a.artifactId}`,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
  }));

  return c.json(result, 200);
});

// --- DELETE /v1/artifacts/:id — Soft-delete artifact ---
app.delete("/v1/artifacts/:id", async (c: AppContext) => {
  // 1. Authenticate
  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Unauthorized");
  }

  // 1b. Check per-API-key rate limit
  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  const artifactId = c.req.param("id") as string;

  // 2. Soft-delete artifact (validates ownership and not-already-deleted in mutation)
  let deleteError: unknown = null;
  try {
    await c.env.runMutation(internal.artifacts.softDeleteArtifact, {
      artifactId,
      ownerId: auth.userId,
    });
  } catch (error: unknown) {
    deleteError = error;
  }

  if (deleteError !== null) {
    const code = getConvexErrorCode(deleteError);
    if (code === "NOT_FOUND") {
      return jsonError(c, 404, "Artifact not found");
    }
    if (code === "FORBIDDEN") {
      return jsonError(c, 403, "Forbidden");
    }
    throw deleteError;
  }

  // 3. Emit artifact_deleted event
  await c.env.runMutation(internal.events.trackEvent, {
    type: "artifact_deleted",
    userId: auth.userId,
    artifactId,
    timestamp: Date.now(),
  });

  // 4. Return success response
  return c.json({ id: artifactId, deleted: true }, 200);
});

// --- Helper: Validate ADMIN_SECRET header ---
function validateAdminSecret(c: AppContext): boolean {
  const adminSecret = process.env.ADMIN_SECRET;
  if (!adminSecret) {
    return false;
  }
  const providedSecret = c.req.header("X-Admin-Secret");
  if (!providedSecret) {
    return false;
  }
  return providedSecret === adminSecret;
}

// --- POST /admin/takedown/:id — Admin takedown of an artifact ---
app.post("/admin/takedown/:id", async (c: AppContext) => {
  if (!validateAdminSecret(c)) {
    return jsonError(c, 401, "Unauthorized");
  }

  const artifactId = c.req.param("id") as string;

  // Parse optional reason from body
  let reason = "Admin takedown";
  try {
    const body = await c.req.json();
    if (body && typeof body.reason === "string" && body.reason.length > 0) {
      reason = body.reason;
    }
  } catch {
    // No body or invalid JSON — use default reason
  }

  // Call the internal takedown mutation
  let takedownError: unknown = null;
  try {
    await c.env.runMutation(internal.abuse.adminTakedown, {
      artifactId,
      reason,
    });
  } catch (error: unknown) {
    takedownError = error;
  }

  if (takedownError !== null) {
    const code = getConvexErrorCode(takedownError);
    if (code === "NOT_FOUND") {
      return jsonError(c, 404, "Artifact not found");
    }
    throw takedownError;
  }

  return c.json({ success: true, artifactId }, 200);
});

// --- POST /admin/abuse-report — Create an abuse report ---
app.post("/admin/abuse-report", async (c: AppContext) => {
  if (!validateAdminSecret(c)) {
    return jsonError(c, 401, "Unauthorized");
  }

  // Parse body
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return jsonError(c, 400, "Invalid JSON body");
  }

  const { artifactId, reporterEmail, reason } = body as {
    artifactId?: string;
    reporterEmail?: string;
    reason?: string;
  };

  if (
    !artifactId ||
    typeof artifactId !== "string" ||
    !reporterEmail ||
    typeof reporterEmail !== "string" ||
    !reason ||
    typeof reason !== "string"
  ) {
    return jsonError(
      c,
      400,
      "Missing required fields: artifactId, reporterEmail, reason",
    );
  }

  // Call the internal abuse report mutation
  await c.env.runMutation(internal.abuse.createAbuseReport, {
    artifactId,
    reporterEmail,
    reason,
  });

  return c.json({ success: true }, 200);
});

const http = new HttpRouterWithHono(app);
auth.addHttpRoutes(http);

registerRoutes(http, stripeComponent, {
  webhookPath: "/stripe/webhook",
  events: {
    "customer.subscription.created": async (
      ctx,
      event: Stripe.CustomerSubscriptionCreatedEvent,
    ) => {
      await handleStripeSubscriptionWebhook(ctx, event);
    },
    "customer.subscription.updated": async (
      ctx,
      event: Stripe.CustomerSubscriptionUpdatedEvent,
    ) => {
      await handleStripeSubscriptionWebhook(ctx, event);
    },
    "customer.subscription.deleted": async (
      ctx,
      event: Stripe.CustomerSubscriptionDeletedEvent,
    ) => {
      await handleStripeSubscriptionWebhook(ctx, event);
    },
  },
});

export default http;
