import { Hono } from "hono";
import { HonoWithConvex, HttpRouterWithHono } from "convex-helpers/server/hono";
import type { ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { hashApiKey } from "./auth";
import {
  generateArtifactId,
  MAX_PAYLOAD_SIZE,
  FREE_TIER_ARTIFACT_LIMIT,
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

  // 5. Check free-tier quota
  if (auth.plan === "free") {
    const activeCount = await c.env.runQuery(
      internal.artifacts.countActiveArtifacts,
      {
        ownerId: auth.userId,
      },
    );
    if (activeCount >= FREE_TIER_ARTIFACT_LIMIT) {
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
  }

  // 6. Generate artifact ID
  const artifactId = generateArtifactId();

  // 7. Store HTML blob in file storage
  const blob = new Blob([body], { type: "text/html" });
  const storageId = await c.env.storage.store(blob);

  // 8. Compute expiresAt for free users
  const expiresAt =
    auth.plan === "free" ? Date.now() + FREE_TIER_TTL_MS : undefined;

  // 9. Create artifact record (transactional mutation)
  await c.env.runMutation(internal.artifacts.createArtifact, {
    artifactId,
    ownerId: auth.userId,
    storageId,
    expiresAt,
  });

  // 10. Emit artifact_created event
  await c.env.runMutation(internal.events.trackEvent, {
    type: "artifact_created",
    userId: auth.userId,
    artifactId,
    timestamp: Date.now(),
  });

  // 11. Return success response
  const siteUrl = process.env.CONVEX_SITE_URL || "";
  const url = `${siteUrl}/a/${artifactId}`;

  return c.json({ id: artifactId, url }, 201);
});

export default new HttpRouterWithHono(app);
