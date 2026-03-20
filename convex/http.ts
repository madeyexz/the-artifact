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

  return { userId: user._id, plan: user.plan };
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

// --- POST /v1/artifacts ---
app.post("/v1/artifacts", async (c: AppContext) => {
  // 1. Authenticate
  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Unauthorized");
  }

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
        403,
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

export default new HttpRouterWithHono(app);
