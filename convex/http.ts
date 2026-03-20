import { Hono } from "hono";
import { HonoWithConvex, HttpRouterWithHono } from "convex-helpers/server/hono";
import type { ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { hashApiKey } from "./auth";
import {
  generateArtifactId,
  MAX_PAYLOAD_SIZE,
  FREE_TIER_TTL_MS,
} from "./artifacts";
import type { Context } from "hono";
import type { Id } from "./_generated/dataModel";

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

  return { userId: user._id, plan: user.plan, apiKeyHash };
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

  // 2. Validate Content-Type
  const contentType = c.req.header("Content-Type");
  if (!contentType || !contentType.toLowerCase().startsWith("text/html")) {
    return jsonError(c, 415, "Content-Type must be text/html");
  }

  // 3. Read body
  const body = await c.req.arrayBuffer();
  if (!body || body.byteLength === 0) {
    return jsonError(c, 400, "Request body must not be empty");
  }

  // 4. Enforce size limit
  if (body.byteLength > MAX_PAYLOAD_SIZE) {
    return jsonError(
      c,
      413,
      `Payload too large. Maximum size is ${MAX_PAYLOAD_SIZE} bytes`,
    );
  }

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
        "Free tier limit reached. Upgrade to Pro for more artifacts.",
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

  // 2. Validate Content-Type
  const contentType = c.req.header("Content-Type");
  if (!contentType || !contentType.toLowerCase().startsWith("text/html")) {
    return jsonError(c, 415, "Content-Type must be text/html");
  }

  // 3. Read body
  const body = await c.req.arrayBuffer();
  if (!body || body.byteLength === 0) {
    return jsonError(c, 400, "Request body must not be empty");
  }

  // 4. Enforce size limit
  if (body.byteLength > MAX_PAYLOAD_SIZE) {
    return jsonError(
      c,
      413,
      `Payload too large. Maximum size is ${MAX_PAYLOAD_SIZE} bytes`,
    );
  }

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
  const result = artifacts.map((a) => ({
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

// --- POST /webhooks/lemonsqueezy — LemonSqueezy webhook handler ---
app.post("/webhooks/lemonsqueezy", async (c: AppContext) => {
  const webhookSecret = process.env.LEMONSQUEEZY_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return c.json({ error: "Webhook secret not configured" }, 500);
  }

  // 1. Get raw body and signature header
  const rawBody = await c.req.text();
  const signatureHeader = c.req.header("X-Signature") ?? "";

  if (!rawBody || !signatureHeader) {
    return c.json({ error: "Invalid signature" }, 401);
  }

  // 2. Verify HMAC-SHA256 signature using Web Crypto API
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(webhookSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signatureBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(rawBody),
  );
  const computedSignature = Array.from(new Uint8Array(signatureBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  // Constant-time comparison
  if (computedSignature.length !== signatureHeader.length) {
    return c.json({ error: "Invalid signature" }, 401);
  }
  let mismatch = 0;
  for (let i = 0; i < computedSignature.length; i++) {
    mismatch |= computedSignature.charCodeAt(i) ^ signatureHeader.charCodeAt(i);
  }
  if (mismatch !== 0) {
    return c.json({ error: "Invalid signature" }, 401);
  }

  // 3. Parse payload
  let payload: {
    meta: {
      event_name: string;
      custom_data?: Record<string, string>;
    };
    data: {
      id: string;
      attributes: {
        customer_id: number;
        status: string;
        cancelled: boolean;
        ends_at: string | null;
        urls?: {
          update_payment_method?: string;
          customer_portal?: string;
        };
        [key: string]: unknown;
      };
    };
  };

  try {
    payload = JSON.parse(rawBody);
  } catch {
    return c.json({ error: "Invalid JSON" }, 400);
  }

  const eventName = payload.meta.event_name;
  const customData = payload.meta.custom_data;
  const userId = customData?.user_id;
  const customerId = String(payload.data.attributes.customer_id);
  const customerPortalUrl = payload.data.attributes.urls?.customer_portal;

  // Helper: check if error is from an unmatched customer (invalid/unknown user ID).
  // This includes Convex argument validation errors for invalid IDs.
  function isUnmatchedCustomerError(error: unknown): boolean {
    if (error instanceof Error) {
      const msg = error.message.toLowerCase();
      // Convex throws argument validation errors for invalid IDs
      if (msg.includes("is not a valid id") || msg.includes("argument") || msg.includes("validator")) {
        return true;
      }
    }
    return false;
  }

  // 4. Route by event_name
  // Return 200 for explicitly ignored events (unknown type, unmatched customer).
  // Return 500 on unexpected mutation errors so LemonSqueezy retries.
  switch (eventName) {
    case "subscription_created": {
      if (!userId) {
        // No user_id in custom data — explicitly ignored (unmatched customer)
        return c.json({ received: true }, 200);
      }
      try {
        await c.env.runMutation(internal.billing.handleSubscriptionCreated, {
          userId: userId as Id<"users">,
          customerId,
          customerPortalUrl,
        });
      } catch (error: unknown) {
        if (isUnmatchedCustomerError(error)) {
          // Invalid user ID — treated as unmatched customer, return 200
          return c.json({ received: true }, 200);
        }
        // Unexpected error — return 500 so LemonSqueezy retries
        console.error("Webhook subscription_created mutation error:", error);
        return c.json({ error: "Internal server error" }, 500);
      }
      break;
    }
    case "subscription_updated": {
      if (!userId) {
        return c.json({ received: true }, 200);
      }
      try {
        await c.env.runMutation(internal.billing.handleSubscriptionUpdated, {
          userId: userId as Id<"users">,
          customerId,
          status: payload.data.attributes.status,
          customerPortalUrl,
        });
      } catch (error: unknown) {
        if (isUnmatchedCustomerError(error)) {
          return c.json({ received: true }, 200);
        }
        console.error("Webhook subscription_updated mutation error:", error);
        return c.json({ error: "Internal server error" }, 500);
      }
      break;
    }
    case "subscription_expired": {
      if (!userId) {
        return c.json({ received: true }, 200);
      }
      try {
        await c.env.runMutation(internal.billing.handleSubscriptionExpired, {
          userId: userId as Id<"users">,
          customerId,
          customerPortalUrl,
        });
      } catch (error: unknown) {
        if (isUnmatchedCustomerError(error)) {
          return c.json({ received: true }, 200);
        }
        console.error("Webhook subscription_expired mutation error:", error);
        return c.json({ error: "Internal server error" }, 500);
      }
      break;
    }
    default:
      // Unknown event — explicitly ignored, return 200 safely
      break;
  }

  return c.json({ received: true }, 200);
});

export default new HttpRouterWithHono(app);
