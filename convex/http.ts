import { registerRoutes } from "@convex-dev/stripe";
import { Hono } from "hono";
import type { GenericActionCtx, GenericDataModel } from "convex/server";
import { ConvexError } from "convex/values";
import { HonoWithConvex, HttpRouterWithHono } from "convex-helpers/server/hono";
import type { ActionCtx } from "./_generated/server";
import { components, internal } from "./_generated/api";
import { auth } from "./auth";
import { generateApiKey, hashApiKey, hashString } from "./_lib/apiKeyUtils";
import {
  generateArtifactId,
  MAX_PAYLOAD_SIZE,
  FREE_TIER_TTL_MS,
} from "./artifacts";
import { generateAppId, MAX_APP_SPEC_SIZE } from "./apps";
import { generateCsvFileId, MAX_CSV_FILE_SIZE } from "./csvFiles";
import { generateDatasetId, MAX_DATASET_PAYLOAD_SIZE } from "./datasets";
import { generateImageId, MAX_IMAGE_PAYLOAD_SIZE } from "./images";
import {
  bucketArtifactSize,
  buildApiKeyActorId,
  buildClientContext,
  buildUserActorId,
  mergeAnalyticsMetadata,
} from "./_lib/analytics";
import { renderSpec } from "./_lib/jsonRender";
import { catalog, catalogPrompt, catalogJsonSchema } from "./_lib/catalog";
import { mapStripeSubscriptionToPlan } from "./billing";
import type { Context } from "hono";
import type { Id } from "./_generated/dataModel";
import type Stripe from "stripe";
import { artifactUrl, csvFileUrl, datasetUrl, imageUrl } from "./_lib/urlUtils";
import {
  getConfiguredFrontendUrl,
  quotaExceededMessage,
} from "./_lib/billingMessages";
import {
  appCatalogJsonSchema,
  appCatalogPrompt,
  listAppCatalogComponents,
  validateAppSpec,
} from "../lib/jsonRender/appSpec";
import {
  generateClaimToken,
  generateWorkspaceId,
  SANDBOX_ACTIVE_PUBLISHABLE_LIMIT,
  UNCLAIMED_WORKSPACE_TTL_MS,
} from "./workspaces";
import {
  handleMcpGet,
  handleMcpOptions,
  handleMcpPost,
} from "./mcp/server";
import {
  handleAuthorizationServerMetadata,
  handleClientRegistration,
  handleProtectedResourceMetadata,
  handleRevokeEndpoint,
  handleTokenEndpoint,
} from "./mcp/oauth";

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
      "Content-Type, Authorization, Idempotency-Key, X-Client-Name, X-Client-Version, X-Run-Id",
    );
  });

app.options("/v1/*", (c) => {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers":
        "Content-Type, Authorization, Idempotency-Key, X-Client-Name, X-Client-Version, X-Run-Id",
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

/** Check whether the Content-Type is text/csv. */
function isCsvContentType(ct: string | undefined): boolean {
  return !!ct && ct.toLowerCase().startsWith("text/csv");
}

function parseAndValidateAppSpec(rawText: string): ReturnType<typeof validateAppSpec> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("Invalid JSON body");
  }
  return validateAppSpec(parsed);
}

function isPlainJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateDatasetName(name: unknown): string {
  if (typeof name !== "string") {
    throw new Error("Dataset name must be a string");
  }

  if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(name)) {
    throw new Error(
      "Dataset name must be 1-64 characters of lowercase letters, numbers, underscores, or hyphens",
    );
  }

  return name;
}

function validateDatasetData(value: unknown): Record<string, unknown> | unknown[] {
  if (Array.isArray(value)) {
    return value;
  }
  if (isPlainJsonObject(value)) {
    return value;
  }
  throw new Error("Dataset data must be a JSON object or array");
}

function parseDatasetCreateBody(rawText: string) {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("Invalid JSON body");
  }

  if (!isPlainJsonObject(parsed)) {
    throw new Error("Request body must be a JSON object");
  }

  const name = validateDatasetName(parsed.name);
  const data = validateDatasetData(parsed.data);
  if (parsed.title !== undefined && typeof parsed.title !== "string") {
    throw new Error("Dataset title must be a string");
  }

  return {
    name,
    title: parsed.title as string | undefined,
    data,
  };
}

function parseDatasetUpdateBody(rawText: string) {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("Invalid JSON body");
  }

  if (!isPlainJsonObject(parsed)) {
    throw new Error("Request body must be a JSON object");
  }

  const data = validateDatasetData(parsed.data);
  if (parsed.title !== undefined && typeof parsed.title !== "string") {
    throw new Error("Dataset title must be a string");
  }

  return {
    title: parsed.title as string | undefined,
    data,
  };
}

const ALLOWED_IMAGE_CONTENT_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
] as const;

function isSupportedImageContentType(
  contentType: string | undefined,
): contentType is (typeof ALLOWED_IMAGE_CONTENT_TYPES)[number] {
  if (!contentType) {
    return false;
  }

  const normalized = contentType.toLowerCase().split(";")[0]?.trim();
  return (ALLOWED_IMAGE_CONTENT_TYPES as readonly string[]).includes(normalized);
}

async function resolveImageBody(
  c: AppContext,
): Promise<
  | { body: ArrayBuffer; contentType: string }
  | { error: ReturnType<typeof jsonError> }
> {
  const contentType = c.req.header("Content-Type");
  if (!isSupportedImageContentType(contentType)) {
    return {
      error: jsonError(
        c,
        415,
        `Content-Type must be one of: ${ALLOWED_IMAGE_CONTENT_TYPES.join(", ")}`,
      ),
    };
  }

  const body = await c.req.arrayBuffer();
  if (!body || body.byteLength === 0) {
    return { error: jsonError(c, 400, "Request body must not be empty") };
  }
  if (body.byteLength > MAX_IMAGE_PAYLOAD_SIZE) {
    return {
      error: jsonError(
        c,
        413,
        `Payload too large. Maximum size is ${MAX_IMAGE_PAYLOAD_SIZE} bytes`,
      ),
    };
  }

  return {
    body,
    contentType: contentType.toLowerCase().split(";")[0]!.trim(),
  };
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

    // Validate + render (renderSpec handles catalog expansion + validation)
    let htmlString: string;
    try {
      htmlString = renderSpec(parsed);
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

type AuthContext = {
  workspaceDbId: Id<"workspaces">;
  workspaceId: string;
  workspaceStatus: "unclaimed" | "active";
  plan: "sandbox" | "free" | "pro";
  claimExpiresAt?: number;
  apiKeyHash: string;
  userId?: Id<"users">;
  keyType: "workspace" | "legacy";
};

function getBearerToken(c: AppContext) {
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
  return token;
}

// --- Helper: Authenticate Bearer token ---
async function authenticateBearer(
  c: AppContext,
): Promise<AuthContext | null> {
  const token = getBearerToken(c);
  if (!token) {
    return null;
  }

  const apiKeyHash = await hashApiKey(token);
  const workspaceKey = await c.env.runQuery(
    internal.workspaces.getWorkspaceKeyByHash,
    {
      apiKeyHash,
    },
  );
  if (workspaceKey) {
    const workspace = await c.env.runQuery(internal.workspaces.getWorkspaceByDbId, {
      workspaceDbId: workspaceKey.workspaceId,
    });
    if (!workspace) {
      return null;
    }

    return {
      workspaceDbId: workspace._id,
      workspaceId: workspace.workspaceId,
      workspaceStatus: workspace.status,
      plan: workspace.plan,
      claimExpiresAt: workspace.claimExpiresAt ?? undefined,
      apiKeyHash,
      userId: workspace.ownerUserId ?? undefined,
      keyType: "workspace",
    };
  }

  const user = await c.env.runQuery(internal.users.getUserByApiKeyHash, {
    apiKeyHash,
  });

  if (!user) {
    return null;
  }

  const workspace = await c.env.runMutation(
    internal.workspaces.ensureDefaultWorkspaceForUser,
    {
      userId: user._id,
    },
  );
  if (!workspace) {
    return null;
  }

  return {
    workspaceDbId: workspace._id,
    workspaceId: workspace.workspaceId,
    workspaceStatus: workspace.status,
    plan: workspace.plan,
    claimExpiresAt: workspace.claimExpiresAt ?? undefined,
    apiKeyHash,
    userId: user._id,
    keyType: "legacy",
  };
}

function getAllowedOps(auth: AuthContext) {
  const allowedOps = [
    "whoami:read",
    "usage:read",
    "catalog:read",
    "artifacts:create",
    "artifacts:update",
    "artifacts:list",
    "artifacts:delete",
    "images:create",
    "images:list",
    "images:delete",
  ];

  if (auth.workspaceStatus === "active") {
    allowedOps.push(
      "csv-files:create",
      "csv-files:list",
      "csv-files:update",
      "csv-files:delete",
      "apps:create",
      "apps:list",
      "apps:update",
      "apps:delete",
      "datasets:create",
      "datasets:list",
      "datasets:update",
      "datasets:delete",
    );
  }

  return allowedOps;
}

function getClientRequestContext(c: AppContext) {
  return buildClientContext({
    clientName: c.req.header("X-Client-Name"),
    clientVersion: c.req.header("X-Client-Version"),
    runId: c.req.header("X-Run-Id"),
    userAgent: c.req.header("User-Agent"),
  });
}

function getRequestId(c: AppContext) {
  return c.req.header("X-Request-Id") ?? crypto.randomUUID();
}

function getRequestIp(c: AppContext) {
  const forwardedFor = c.req.header("X-Forwarded-For");
  if (forwardedFor) {
    return forwardedFor.split(",")[0]?.trim() || "unknown";
  }
  return "unknown";
}

function buildApiEventMetadata(
  c: AppContext,
  route: string,
  requestId: string,
  auth?: AuthContext | null,
  extra?: Record<string, unknown>,
) {
  return mergeAnalyticsMetadata(
    {
      source_surface: route === "/a/:id" ? "public_artifact" : "api",
      route,
      method: c.req.method,
      request_id: requestId,
      auth_state: auth ? auth.keyType : "missing",
      actor_type: auth ? "api_key_actor" : "anonymous_web",
      actor_id: auth ? buildApiKeyActorId(auth.apiKeyHash) : undefined,
      user_actor_id: auth?.userId ? buildUserActorId(auth.userId) : undefined,
      plan: auth?.plan,
      workspace_id: auth?.workspaceId,
      workspace_status: auth?.workspaceStatus,
    },
    getClientRequestContext(c),
    extra,
  );
}

function buildArtifactPayloadMetadata(bytes: number) {
  return {
    request_bytes: bytes,
    artifact_size_bucket: bucketArtifactSize(bytes),
  };
}

function buildImagePayloadMetadata(bytes: number) {
  return {
    request_bytes: bytes,
    image_size_bucket: bucketArtifactSize(bytes),
  };
}

function toHex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function getIdempotencyKey(c: AppContext) {
  return c.req.header("Idempotency-Key") ?? null;
}

function claimRequiredResponse(c: AppContext) {
  return jsonError(c, 403, "Claim required before using app endpoints");
}

async function getIdempotentResponse(
  c: AppContext,
  scope: { scopeKind: "ip" | "workspace"; scopeId: string },
  requestHash: string,
): Promise<Response | null> {
  const idempotencyKey = getIdempotencyKey(c);
  if (!idempotencyKey) {
    return null;
  }

  const existing = await c.env.runQuery(internal.idempotency.getIdempotencyRecord, {
    scopeKind: scope.scopeKind,
    scopeId: scope.scopeId,
    method: c.req.method,
    path: c.req.path,
    idempotencyKey,
  });
  if (!existing) {
    return null;
  }

  if (existing.requestHash !== requestHash) {
    return jsonError(c, 409, "Idempotency key reused with different request payload");
  }

  return new Response(existing.responseBody, {
    status: existing.responseStatus,
    headers: {
      "Content-Type": "application/json",
      "X-Idempotent-Replay": "true",
    },
  });
}

async function storeIdempotentJsonResponse(
  c: AppContext,
  scope: { scopeKind: "ip" | "workspace"; scopeId: string },
  requestHash: string,
  response: Response,
): Promise<Response> {
  const idempotencyKey = getIdempotencyKey(c);
  if (!idempotencyKey) {
    return response;
  }

  const bodyText = await response.clone().text();
  try {
    await c.env.runMutation(internal.idempotency.putIdempotencyRecord, {
      scopeKind: scope.scopeKind,
      scopeId: scope.scopeId,
      method: c.req.method,
      path: c.req.path,
      idempotencyKey,
      requestHash,
      responseStatus: response.status,
      responseBody: bodyText,
    });
  } catch (error) {
    const code = getConvexErrorCode(error);
    if (code === "CONFLICT") {
      return jsonError(c, 409, "Idempotency key reused with different request payload");
    }
    throw error;
  }

  return response;
}

async function trackHttpEvent(
  c: AppContext,
  args: {
    type: string;
    route: string;
    requestId: string;
    auth?: AuthContext | null;
    artifactId?: string;
    forwardToPostHog?: boolean;
    metadata?: Record<string, unknown>;
  },
) {
  const metadata = buildApiEventMetadata(
    c,
    args.route,
    args.requestId,
    args.auth,
    args.metadata,
  );

  await c.env.runMutation(internal.events.trackEvent, {
    type: args.type as any,
    userId: args.auth?.userId,
    actorId:
      typeof metadata?.actor_id === "string" ? metadata.actor_id : undefined,
    artifactId: args.artifactId,
    forwardToPostHog: args.forwardToPostHog,
    metadata,
    timestamp: Date.now(),
  });
}

async function trackApiRequestCompleted(
  c: AppContext,
  args: {
    route: string;
    requestId: string;
    startedAt: number;
    statusCode: number;
    auth?: AuthContext | null;
    artifactId?: string;
    metadata?: Record<string, unknown>;
  },
) {
  await trackHttpEvent(c, {
    type: "api_request_completed",
    route: args.route,
    requestId: args.requestId,
    auth: args.auth,
    artifactId: args.artifactId,
    metadata: mergeAnalyticsMetadata(args.metadata, {
      status_code: args.statusCode,
      latency_ms: Date.now() - args.startedAt,
    }),
    forwardToPostHog: false,
  });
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

function getFrontendUrl() {
  return getConfiguredFrontendUrl();
}

function notFoundRedirect(variant: "expired" | "not_found") {
  const path = variant === "expired" ? "/expired" : "/artifact-not-found";
  return new Response(null, {
    status: 302,
    headers: { Location: `${getFrontendUrl()}${path}` },
  });
}

// --- GET /i/:id — Public image serving ---
const serveImage = async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/i/:id";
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
      await trackHttpEvent(c, {
        type: "rate_limit_hit",
        route,
        requestId,
        forwardToPostHog: false,
        metadata: {
          actor_type: "anonymous_web",
          auth_state: "public",
          rate_limit_scope: "ip",
          status_code: 429,
        },
      });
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
    await trackHttpEvent(c, {
      type: "rate_limit_hit",
      route,
      requestId,
      forwardToPostHog: false,
      metadata: {
        actor_type: "anonymous_web",
        auth_state: "public",
        rate_limit_scope: "ip",
        status_code: 429,
      },
    });
    return new Response("Rate limit exceeded. Try again later.", {
      status: 429,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Retry-After": "1",
      },
    });
  }

  const imageId = c.req.param("id") as string;
  const image = await c.env.runQuery(internal.images.getByImageId, { imageId });

  if (!image || image.deletedAt) {
    await trackHttpEvent(c, {
      type: "image_view_failed",
      route,
      requestId,
      artifactId: imageId,
      metadata: {
        actor_type: "anonymous_web",
        auth_state: "public",
        status_code: 404,
        failure_reason: image ? "deleted" : "not_found",
        latency_ms: Date.now() - startedAt,
      },
    });
    return new Response("Not Found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const blob = await c.env.storage.get(image.storageId);
  if (!blob) {
    await trackHttpEvent(c, {
      type: "image_view_failed",
      route,
      requestId,
      artifactId: imageId,
      metadata: {
        actor_type: "anonymous_web",
        auth_state: "public",
        status_code: 404,
        failure_reason: "missing_blob",
        latency_ms: Date.now() - startedAt,
      },
    });
    return new Response("Not Found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const imageBytes = await blob.arrayBuffer();
  await c.env.scheduler.runAfter(0, internal.images.recordImageView, {
    imageId,
    imageSizeBytes: imageBytes.byteLength,
  });

  return new Response(imageBytes, {
    status: 200,
    headers: {
      "Content-Type": image.contentType,
      "Content-Length": String(imageBytes.byteLength),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "cross-origin",
    },
  });
};
app.get("/i/:id", serveImage);

// --- GET /c/:id — Public CSV file serving ---
app.get("/c/:id", async (c: AppContext) => {
  const requestId = getRequestId(c);
  const route = "/c/:id";
  const csvFileId = c.req.param("id") as string;

  const file = await c.env.runQuery(internal.csvFiles.getByCsvFileId, {
    csvFileId,
  });

  if (!file || file.deletedAt) {
    await trackHttpEvent(c, {
      type: "csv_file_view_failed",
      route,
      requestId,
      artifactId: csvFileId,
      metadata: {
        actor_type: "anonymous_web",
        auth_state: "public",
        status_code: 404,
        failure_reason: file ? "deleted" : "not_found",
      },
    });
    return new Response("Not Found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const byteSize = new TextEncoder().encode(file.content).byteLength;
  await c.env.scheduler.runAfter(0, internal.csvFiles.recordCsvFileView, {
    csvFileId,
    csvSizeBytes: byteSize,
  });

  return new Response(file.content, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Length": String(byteSize),
      "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
      "Access-Control-Allow-Origin": "*",
      "Cross-Origin-Resource-Policy": "cross-origin",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

// --- GET /d/:workspaceId/:name.json — Public dataset serving ---
app.get("/d/:workspaceId/:name.json", async (c: AppContext) => {
  const requestId = getRequestId(c);
  const route = "/d/:workspaceId/:name.json";
  const workspaceId = c.req.param("workspaceId") as string;
  const pathName = c.req.path.split("/").pop() ?? "";
  const name = (c.req.param("name") as string | undefined) ?? pathName.replace(/\.json$/, "");

  const workspace = await c.env.runQuery(internal.workspaces.getWorkspaceByPublicId, {
    workspaceId,
  });

  if (!workspace) {
    await trackHttpEvent(c, {
      type: "dataset_view_failed",
      route,
      requestId,
      metadata: {
        actor_type: "anonymous_web",
        auth_state: "public",
        status_code: 404,
        failure_reason: "workspace_not_found",
        workspace_id: workspaceId,
        dataset_name: name,
      },
    });
    return new Response("Not Found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const dataset = await c.env.runQuery(internal.datasets.getByWorkspaceIdAndName, {
    workspaceId: workspace._id,
    name,
  });

  if (!dataset || dataset.deletedAt) {
    await trackHttpEvent(c, {
      type: "dataset_view_failed",
      route,
      requestId,
      artifactId: dataset?.datasetId,
      metadata: {
        actor_type: "anonymous_web",
        auth_state: "public",
        status_code: 404,
        failure_reason: dataset ? "deleted" : "not_found",
        workspace_id: workspace.workspaceId,
        dataset_name: name,
      },
    });
    return new Response("Not Found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const body = JSON.stringify(dataset.data);
  const datasetSizeBytes = new TextEncoder().encode(body).byteLength;
  await c.env.scheduler.runAfter(0, internal.datasets.recordDatasetView, {
    datasetId: dataset.datasetId,
    datasetSizeBytes,
  });

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
      "Access-Control-Allow-Origin": "*",
      "Cross-Origin-Resource-Policy": "cross-origin",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

// --- GET /a/:id[/:slug] — Public artifact serving ---
// Both routes share the same handler; the slug segment is cosmetic (ignored during lookup).
const serveArtifact = async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/a/:id";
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
      await trackHttpEvent(c, {
        type: "rate_limit_hit",
        route,
        requestId,
        forwardToPostHog: false,
        metadata: {
          actor_type: "anonymous_web",
          auth_state: "public",
          rate_limit_scope: "ip",
          status_code: 429,
        },
      });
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
    await trackHttpEvent(c, {
      type: "rate_limit_hit",
      route,
      requestId,
      forwardToPostHog: false,
      metadata: {
        actor_type: "anonymous_web",
        auth_state: "public",
        rate_limit_scope: "ip",
        status_code: 429,
      },
    });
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

  // Artifact never existed
  if (!artifact) {
    await trackHttpEvent(c, {
      type: "artifact_view_failed",
      route,
      requestId,
      artifactId,
      metadata: {
        actor_type: "anonymous_web",
        auth_state: "public",
        status_code: 404,
        failure_reason: "not_found",
      },
    });
    return notFoundRedirect("not_found");
  }

  const now = Date.now();

  // Deleted (including admin takedown)
  if (artifact.deletedAt) {
    await trackHttpEvent(c, {
      type: "artifact_view_failed",
      route,
      requestId,
      artifactId,
      metadata: {
        actor_type: "anonymous_web",
        auth_state: "public",
        status_code: 404,
        failure_reason: "deleted",
      },
    });
    return notFoundRedirect("not_found");
  }

  // Expired — show upsell page
  if (artifact.expiresAt && artifact.expiresAt <= now) {
    await trackHttpEvent(c, {
      type: "artifact_view_failed",
      route,
      requestId,
      artifactId,
      metadata: {
        actor_type: "anonymous_web",
        auth_state: "public",
        status_code: 302,
        failure_reason: "expired",
        latency_ms: Date.now() - startedAt,
      },
    });
    return notFoundRedirect("expired");
  }

  // Retrieve HTML blob from storage
  const blob = await c.env.storage.get(artifact.storageId);
  if (!blob) {
    await trackHttpEvent(c, {
      type: "artifact_view_failed",
      route,
      requestId,
      artifactId,
      metadata: {
        actor_type: "anonymous_web",
        auth_state: "public",
        status_code: 404,
        failure_reason: "missing_blob",
      },
    });
    return notFoundRedirect("not_found");
  }

  const htmlBytes = await blob.arrayBuffer();

  // Schedule non-blocking view tracking
  await c.env.scheduler.runAfter(0, internal.artifacts.recordView, {
    artifactId,
    artifactSizeBytes: htmlBytes.byteLength,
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
};
app.get("/a/:id", serveArtifact);
app.get("/a/:id/:slug", serveArtifact);

// --- POST /v1/keys ---
app.post("/v1/keys", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/v1/keys";

  if (process.env.ANONYMOUS_KEY_CREATION_ENABLED === "false") {
    const response = jsonError(c, 403, "Anonymous key creation is disabled");
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: response.status,
    });
    return response;
  }

  let body: { name?: string } = {};
  try {
    const rawText = await c.req.text();
    if (rawText.trim().length > 0) {
      body = JSON.parse(rawText) as { name?: string };
    }
  } catch {
    const response = jsonError(c, 400, "Invalid JSON body");
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: response.status,
    });
    return response;
  }

  const rateLimitResult = await c.env.runMutation(
    internal.rateLimit.consumeWorkspaceCreateIpRateLimit,
    { ip: getRequestIp(c) },
  );
  if (!rateLimitResult.ok) {
    const response = rateLimitResponse(rateLimitResult.retryAfter!);
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: response.status,
    });
    return response;
  }

  const apiKey = generateApiKey();
  const apiKeyHash = await hashApiKey(apiKey);
  const workspaceId = generateWorkspaceId();
  const claimToken = generateClaimToken();
  const claimTokenHash = await hashString(claimToken);
  const claimExpiresAt = Date.now() + UNCLAIMED_WORKSPACE_TTL_MS;

  await c.env.runMutation(internal.workspaces.createPersonalWorkspace, {
    workspaceId,
    name: body.name,
    apiKeyHash,
    keyName: "default",
    claimTokenHash,
    claimExpiresAt,
  });

  const response = c.json(
    {
      workspaceId,
      apiKey,
      claimUrl: `${getFrontendUrl()}/claim?workspaceId=${encodeURIComponent(
        workspaceId,
      )}&token=${encodeURIComponent(claimToken)}`,
      workspaceStatus: "active",
      plan: "free",
      keyType: "workspace",
    },
    201,
  );

  await trackHttpEvent(c, {
    type: "workspace_created",
    route,
    requestId,
    metadata: {
      workspace_id: workspaceId,
      workspace_status: "active",
      plan: "free",
      source_surface: "no_login_key",
    },
  });
  await trackApiRequestCompleted(c, {
    route,
    requestId,
    startedAt,
    statusCode: response.status,
  });

  return response;
});

// --- POST /v1/workspaces ---
app.post("/v1/workspaces", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/v1/workspaces";

  let body: { name?: string } = {};
  try {
    const rawText = await c.req.text();
    if (rawText.trim().length > 0) {
      body = JSON.parse(rawText) as { name?: string };
    }
  } catch {
    const response = jsonError(c, 400, "Invalid JSON body");
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: response.status,
    });
    return response;
  }

  const rateLimitResult = await c.env.runMutation(
    internal.rateLimit.consumeWorkspaceCreateIpRateLimit,
    { ip: getRequestIp(c) },
  );
  if (!rateLimitResult.ok) {
    const response = rateLimitResponse(rateLimitResult.retryAfter!);
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: response.status,
    });
    return response;
  }

  const apiKey = generateApiKey();
  const apiKeyHash = await hashApiKey(apiKey);
  const workspaceId = generateWorkspaceId();
  const claimToken = generateClaimToken();
  const claimTokenHash = await hashString(claimToken);
  const claimExpiresAt = Date.now() + UNCLAIMED_WORKSPACE_TTL_MS;

  await c.env.runMutation(internal.workspaces.createWorkspace, {
    workspaceId,
    name: body.name,
    plan: "sandbox",
    claimTokenHash,
    claimExpiresAt,
    apiKeyHash,
    keyName: "default",
  });

  const response = c.json(
    {
      workspaceId,
      apiKey,
      claimUrl: `${getFrontendUrl()}/claim?workspaceId=${encodeURIComponent(
        workspaceId,
      )}&token=${encodeURIComponent(claimToken)}`,
      workspaceStatus: "unclaimed",
    },
    201,
  );

  await trackHttpEvent(c, {
    type: "workspace_created",
    route,
    requestId,
    metadata: {
      workspace_id: workspaceId,
      workspace_status: "unclaimed",
    },
  });
  await trackApiRequestCompleted(c, {
    route,
    requestId,
    startedAt,
    statusCode: response.status,
  });

  return response;
});

// --- GET /v1/whoami ---
app.get("/v1/whoami", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/v1/whoami";
  const auth = await authenticateBearer(c);

  if (!auth) {
    const response = jsonError(c, 401, "Unauthorized");
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: response.status,
    });
    return response;
  }

  const response = c.json(
    {
      workspaceId: auth.workspaceId,
      workspaceStatus: auth.workspaceStatus,
      plan: auth.plan,
      keyType: auth.keyType,
      allowedOps: getAllowedOps(auth),
    },
    200,
  );

  await trackApiRequestCompleted(c, {
    route,
    requestId,
    startedAt,
    statusCode: response.status,
    auth,
  });
  return response;
});

// --- GET /v1/usage ---
app.get("/v1/usage", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/v1/usage";
  const auth = await authenticateBearer(c);

  if (!auth) {
    const response = jsonError(c, 401, "Unauthorized");
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: response.status,
    });
    return response;
  }

  const counts = await c.env.runQuery(internal.workspaces.getWorkspaceUsage, {
    workspaceDbId: auth.workspaceDbId,
  });

  const response = c.json(
    {
      workspaceId: auth.workspaceId,
      workspaceStatus: auth.workspaceStatus,
      plan: auth.plan,
      counts,
      limits: {
        activeArtifactsAndAppsLimit:
          auth.plan === "pro" ? null : SANDBOX_ACTIVE_PUBLISHABLE_LIMIT,
        activeImagesLimit:
          auth.workspaceStatus === "unclaimed"
            ? SANDBOX_ACTIVE_PUBLISHABLE_LIMIT
            : null,
        artifactTtlMs: auth.plan === "pro" ? null : FREE_TIER_TTL_MS,
        workspaceExpiresAt:
          auth.workspaceStatus === "unclaimed"
            ? auth.claimExpiresAt ?? null
            : null,
        rateLimitTier: auth.plan,
      },
    },
    200,
  );

  await trackApiRequestCompleted(c, {
    route,
    requestId,
    startedAt,
    statusCode: response.status,
    auth,
  });
  return response;
});

// --- POST /v1/images ---
app.post("/v1/images", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/v1/images";
  let requestBytes = 0;

  const auth = await authenticateBearer(c);
  if (!auth) {
    const response = jsonError(c, 401, "Unauthorized");
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: response.status,
      metadata: { request_bytes: requestBytes },
    });
    return response;
  }

  const result = await resolveImageBody(c);
  if ("error" in result) {
    await trackHttpEvent(c, {
      type: "image_create_failed",
      route,
      requestId,
      auth,
      metadata: {
        failure_reason: "invalid_body",
        status_code: result.error.status,
      },
    });
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: result.error.status,
      auth,
      metadata: { request_bytes: requestBytes },
    });
    return result.error;
  }

  requestBytes = result.body.byteLength;
  const requestHash = await hashString(
    JSON.stringify({
      contentType: result.contentType,
      body: toHex(result.body),
    }),
  );
  const replay = await getIdempotentResponse(
    c,
    { scopeKind: "workspace", scopeId: auth.workspaceId },
    requestHash,
  );
  if (replay) {
    return replay;
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) {
    await trackHttpEvent(c, {
      type: "rate_limit_hit",
      route,
      requestId,
      auth,
      forwardToPostHog: false,
      metadata: {
        rate_limit_scope: "api_key",
        status_code: rateLimited.status,
      },
    });
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: rateLimited.status,
      auth,
      metadata: { request_bytes: requestBytes },
    });
    return rateLimited;
  }

  if (auth.workspaceStatus === "unclaimed") {
    const usage = await c.env.runQuery(internal.workspaces.getWorkspaceUsage, {
      workspaceDbId: auth.workspaceDbId,
    });
    if (usage.activeArtifacts + usage.activeImages >= SANDBOX_ACTIVE_PUBLISHABLE_LIMIT) {
      const response = jsonError(
        c,
        402,
        "Sandbox limit reached. Claim this workspace to keep going.",
      );
      await trackApiRequestCompleted(c, {
        route,
        requestId,
        startedAt,
        statusCode: response.status,
        auth,
        metadata: { request_bytes: requestBytes },
      });
      return response;
    }
  }

  const imageId = generateImageId();
  const blob = new Blob([result.body], { type: result.contentType });
  const storageId = await c.env.storage.store(blob);

  try {
    await c.env.runMutation(internal.images.createImage, {
      imageId,
      ownerId: auth.userId,
      workspaceId: auth.workspaceDbId,
      storageId,
      contentType: result.contentType,
      byteSize: requestBytes,
    });
  } catch (error) {
    await c.env.storage.delete(storageId);
    await trackHttpEvent(c, {
      type: "image_create_failed",
      route,
      requestId,
      auth,
      artifactId: imageId,
      metadata: {
        failure_reason: "internal_error",
        status_code: 500,
        ...buildImagePayloadMetadata(requestBytes),
      },
    });
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: 500,
      auth,
      artifactId: imageId,
      metadata: buildImagePayloadMetadata(requestBytes),
    });
    throw error;
  }

  await trackHttpEvent(c, {
    type: "image_created",
    route,
    requestId,
    auth,
    artifactId: imageId,
    metadata: buildImagePayloadMetadata(requestBytes),
  });

  const siteUrl = process.env.CONVEX_SITE_URL || "";
  const response = c.json(
    {
      id: imageId,
      url: imageUrl(siteUrl, imageId),
      contentType: result.contentType,
      size: requestBytes,
    },
    201,
  );
  await trackApiRequestCompleted(c, {
    route,
    requestId,
    startedAt,
    statusCode: response.status,
    auth,
    artifactId: imageId,
    metadata: buildImagePayloadMetadata(requestBytes),
  });
  return await storeIdempotentJsonResponse(
    c,
    { scopeKind: "workspace", scopeId: auth.workspaceId },
    requestHash,
    response,
  );
});

// --- GET /v1/images ---
app.get("/v1/images", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/v1/images";

  const auth = await authenticateBearer(c);
  if (!auth) {
    const response = jsonError(c, 401, "Unauthorized");
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: response.status,
    });
    return response;
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) {
    await trackHttpEvent(c, {
      type: "rate_limit_hit",
      route,
      requestId,
      auth,
      forwardToPostHog: false,
      metadata: {
        rate_limit_scope: "api_key",
        status_code: rateLimited.status,
      },
    });
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: rateLimited.status,
      auth,
    });
    return rateLimited;
  }

  const images = await c.env.runQuery(internal.images.listWorkspaceImages, {
    workspaceId: auth.workspaceDbId,
  });
  const siteUrl = process.env.CONVEX_SITE_URL || "";
  const response = c.json(
    images.map((image: (typeof images)[number]) => ({
      id: image.imageId,
      url: imageUrl(siteUrl, image.imageId),
      contentType: image.contentType,
      size: image.byteSize,
      createdAt: image.createdAt,
      updatedAt: image.updatedAt,
    })),
    200,
  );
  await trackApiRequestCompleted(c, {
    route,
    requestId,
    startedAt,
    statusCode: response.status,
    auth,
    metadata: { image_count: images.length },
  });
  return response;
});

// --- DELETE /v1/images/:id ---
app.delete("/v1/images/:id", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/v1/images/:id";
  const imageId = c.req.param("id") as string;

  const auth = await authenticateBearer(c);
  if (!auth) {
    const response = jsonError(c, 401, "Unauthorized");
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: response.status,
    });
    return response;
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) {
    await trackHttpEvent(c, {
      type: "rate_limit_hit",
      route,
      requestId,
      auth,
      forwardToPostHog: false,
      metadata: {
        rate_limit_scope: "api_key",
        status_code: rateLimited.status,
      },
    });
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: rateLimited.status,
      auth,
      artifactId: imageId,
    });
    return rateLimited;
  }

  try {
    await c.env.runMutation(internal.images.softDeleteImageInWorkspace, {
      imageId,
      workspaceId: auth.workspaceDbId,
    });
  } catch (error) {
    const code = getConvexErrorCode(error);
    const status = code === "FORBIDDEN" ? 403 : 404;
    const message = code === "FORBIDDEN" ? "Forbidden" : "Image not found";
    const failureReason = code === "FORBIDDEN" ? "forbidden" : "not_found";

    await trackHttpEvent(c, {
      type: "image_delete_failed",
      route,
      requestId,
      auth,
      artifactId: imageId,
      metadata: {
        failure_reason: failureReason,
        status_code: status,
      },
    });
    const response = jsonError(c, status, message);
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: response.status,
      auth,
      artifactId: imageId,
    });
    return response;
  }

  await trackHttpEvent(c, {
    type: "image_deleted",
    route,
    requestId,
    auth,
    artifactId: imageId,
  });
  const response = c.json({ id: imageId, deleted: true }, 200);
  await trackApiRequestCompleted(c, {
    route,
    requestId,
    startedAt,
    statusCode: response.status,
    auth,
    artifactId: imageId,
  });
  return response;
});

// --- POST /v1/datasets ---
app.post("/v1/datasets", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/v1/datasets";

  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Unauthorized");
  }

  if (auth.workspaceStatus !== "active") {
    await trackHttpEvent(c, {
      type: "claim_required_blocked",
      route,
      requestId,
      auth,
      forwardToPostHog: false,
    });
    return claimRequiredResponse(c);
  }

  const rawText = await c.req.text();
  if (!rawText || rawText.trim().length === 0) {
    return jsonError(c, 400, "Request body must not be empty");
  }
  if (new TextEncoder().encode(rawText).byteLength > MAX_DATASET_PAYLOAD_SIZE) {
    return jsonError(
      c,
      413,
      `Dataset payload too large. Maximum size is ${MAX_DATASET_PAYLOAD_SIZE} bytes`,
    );
  }

  let body: ReturnType<typeof parseDatasetCreateBody>;
  try {
    body = parseDatasetCreateBody(rawText);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid dataset body";
    await trackHttpEvent(c, {
      type: "dataset_create_failed",
      route,
      requestId,
      auth,
      metadata: { failure_reason: "invalid_body", status_code: 400 },
    });
    return jsonError(c, 400, message);
  }

  const datasetBytes = new TextEncoder().encode(JSON.stringify(body.data)).byteLength;
  const requestHash = await hashString(JSON.stringify(body));
  const replay = await getIdempotentResponse(
    c,
    { scopeKind: "workspace", scopeId: auth.workspaceId },
    requestHash,
  );
  if (replay) {
    return replay;
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  const datasetId = generateDatasetId();
  try {
    await c.env.runMutation(internal.datasets.createDataset, {
      datasetId,
      ownerId: auth.userId,
      workspaceId: auth.workspaceDbId,
      name: body.name,
      title: body.title,
      data: body.data,
      byteSize: datasetBytes,
    });
  } catch (error) {
    const code = getConvexErrorCode(error);
    if (code === "CONFLICT") {
      await trackHttpEvent(c, {
        type: "dataset_create_failed",
        route,
        requestId,
        auth,
        artifactId: datasetId,
        metadata: {
          failure_reason: "name_conflict",
          status_code: 409,
          dataset_name: body.name,
        },
      });
      return jsonError(c, 409, "Dataset name already exists");
    }
    throw error;
  }

  await trackHttpEvent(c, {
    type: "dataset_created",
    route,
    requestId,
    auth,
    artifactId: datasetId,
    metadata: {
      dataset_name: body.name,
      dataset_bytes: datasetBytes,
    },
  });

  const siteUrl = process.env.CONVEX_SITE_URL || "";
  const response = c.json(
    {
      id: datasetId,
      name: body.name,
      url: datasetUrl(siteUrl, auth.workspaceId, body.name),
      created: true,
    },
    201,
  );
  await trackApiRequestCompleted(c, {
    route,
    requestId,
    startedAt,
    statusCode: response.status,
    auth,
    artifactId: datasetId,
  });
  return await storeIdempotentJsonResponse(
    c,
    { scopeKind: "workspace", scopeId: auth.workspaceId },
    requestHash,
    response,
  );
});

// --- GET /v1/datasets ---
app.get("/v1/datasets", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/v1/datasets";

  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Unauthorized");
  }

  if (auth.workspaceStatus !== "active") {
    await trackHttpEvent(c, {
      type: "claim_required_blocked",
      route,
      requestId,
      auth,
      forwardToPostHog: false,
    });
    return claimRequiredResponse(c);
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  const datasets = await c.env.runQuery(internal.datasets.listWorkspaceDatasets, {
    workspaceId: auth.workspaceDbId,
  });
  const siteUrl = process.env.CONVEX_SITE_URL || "";
  const response = c.json(
    datasets.map((dataset) => ({
      id: dataset.datasetId,
      name: dataset.name,
      title: dataset.title,
      url: datasetUrl(siteUrl, auth.workspaceId, dataset.name),
      size: dataset.byteSize,
      createdAt: dataset.createdAt,
      updatedAt: dataset.updatedAt,
    })),
    200,
  );

  await trackApiRequestCompleted(c, {
    route,
    requestId,
    startedAt,
    statusCode: response.status,
    auth,
    metadata: { dataset_count: datasets.length },
  });
  return response;
});

// --- GET /v1/csv-files ---
app.get("/v1/csv-files", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/v1/csv-files";

  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Unauthorized");
  }

  if (auth.workspaceStatus !== "active") {
    await trackHttpEvent(c, {
      type: "claim_required_blocked",
      route,
      requestId,
      auth,
      forwardToPostHog: false,
    });
    return claimRequiredResponse(c);
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  const files = await c.env.runQuery(internal.csvFiles.listWorkspaceCsvFiles, {
    workspaceId: auth.workspaceDbId,
  });

  const response = c.json(
    files.map((file) => ({
      id: file.csvFileId,
      title: file.title,
      url: csvFileUrl(process.env.CONVEX_SITE_URL || "", file.csvFileId),
      contentType: "text/csv",
      size: file.byteSize,
      createdAt: file.createdAt,
      updatedAt: file.updatedAt,
    })),
    200,
  );
  await trackApiRequestCompleted(c, {
    route,
    requestId,
    startedAt,
    statusCode: response.status,
    auth,
    metadata: { csv_file_count: files.length },
  });
  return response;
});

// --- PUT /v1/csv-files/:id ---
app.put("/v1/csv-files/:id", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/v1/csv-files/:id";
  const csvFileId = c.req.param("id") as string;

  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Unauthorized");
  }

  if (auth.workspaceStatus !== "active") {
    await trackHttpEvent(c, {
      type: "claim_required_blocked",
      route,
      requestId,
      auth,
      forwardToPostHog: false,
    });
    return claimRequiredResponse(c);
  }

  const contentType = c.req.header("Content-Type");
  if (!isCsvContentType(contentType)) {
    return jsonError(c, 415, "Content-Type must be text/csv");
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  const rawText = await c.req.text();
  if (!rawText || rawText.trim().length === 0) {
    return jsonError(c, 400, "Request body must not be empty");
  }

  const byteSize = new TextEncoder().encode(rawText).byteLength;
  if (byteSize > MAX_CSV_FILE_SIZE) {
    return jsonError(
      c,
      413,
      `CSV payload too large. Maximum size is ${MAX_CSV_FILE_SIZE} bytes`,
    );
  }

  const title = c.req.header("X-CSV-Title") || undefined;

  try {
    await c.env.runMutation(internal.csvFiles.updateCsvFileInWorkspace, {
      csvFileId,
      workspaceId: auth.workspaceDbId,
      title,
      content: rawText,
      byteSize,
    });
  } catch (error) {
    const code = getConvexErrorCode(error);
    if (code === "NOT_FOUND") {
      await trackHttpEvent(c, {
        type: "csv_file_update_failed",
        route,
        requestId,
        auth,
        artifactId: csvFileId,
        metadata: {
          failure_reason: "not_found",
          status_code: 404,
        },
      });
      return jsonError(c, 404, "CSV file not found");
    }
    if (code === "FORBIDDEN") {
      await trackHttpEvent(c, {
        type: "csv_file_update_failed",
        route,
        requestId,
        auth,
        artifactId: csvFileId,
        metadata: {
          failure_reason: "forbidden",
          status_code: 403,
        },
      });
      return jsonError(c, 403, "Forbidden");
    }
    throw error;
  }

  await trackHttpEvent(c, {
    type: "csv_file_updated",
    route,
    requestId,
    auth,
    artifactId: csvFileId,
    metadata: {
      content_type: "text/csv",
      request_bytes: byteSize,
    },
  });

  const response = c.json(
    {
      id: csvFileId,
      url: csvFileUrl(process.env.CONVEX_SITE_URL || "", csvFileId),
      contentType: "text/csv",
      size: byteSize,
      updated: true,
    },
    200,
  );
  await trackApiRequestCompleted(c, {
    route,
    requestId,
    startedAt,
    statusCode: response.status,
    auth,
    artifactId: csvFileId,
    metadata: { request_bytes: byteSize },
  });
  return response;
});

// --- DELETE /v1/csv-files/:id ---
app.delete("/v1/csv-files/:id", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/v1/csv-files/:id";
  const csvFileId = c.req.param("id") as string;

  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Unauthorized");
  }

  if (auth.workspaceStatus !== "active") {
    await trackHttpEvent(c, {
      type: "claim_required_blocked",
      route,
      requestId,
      auth,
      forwardToPostHog: false,
    });
    return claimRequiredResponse(c);
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  try {
    await c.env.runMutation(internal.csvFiles.softDeleteCsvFileInWorkspace, {
      csvFileId,
      workspaceId: auth.workspaceDbId,
    });
  } catch (error) {
    const code = getConvexErrorCode(error);
    if (code === "NOT_FOUND") {
      await trackHttpEvent(c, {
        type: "csv_file_delete_failed",
        route,
        requestId,
        auth,
        artifactId: csvFileId,
        metadata: {
          failure_reason: "not_found",
          status_code: 404,
        },
      });
      return jsonError(c, 404, "CSV file not found");
    }
    if (code === "FORBIDDEN") {
      await trackHttpEvent(c, {
        type: "csv_file_delete_failed",
        route,
        requestId,
        auth,
        artifactId: csvFileId,
        metadata: {
          failure_reason: "forbidden",
          status_code: 403,
        },
      });
      return jsonError(c, 403, "Forbidden");
    }
    throw error;
  }

  await trackHttpEvent(c, {
    type: "csv_file_deleted",
    route,
    requestId,
    auth,
    artifactId: csvFileId,
  });

  const response = c.json({ id: csvFileId, deleted: true }, 200);
  await trackApiRequestCompleted(c, {
    route,
    requestId,
    startedAt,
    statusCode: response.status,
    auth,
    artifactId: csvFileId,
  });
  return response;
});

// --- PUT /v1/datasets/:name ---
app.put("/v1/datasets/:name", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/v1/datasets/:name";
  const name = c.req.param("name") as string;

  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Unauthorized");
  }

  if (auth.workspaceStatus !== "active") {
    await trackHttpEvent(c, {
      type: "claim_required_blocked",
      route,
      requestId,
      auth,
      forwardToPostHog: false,
    });
    return claimRequiredResponse(c);
  }

  let validatedName: string;
  try {
    validatedName = validateDatasetName(name);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid dataset name";
    return jsonError(c, 400, message);
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  const rawText = await c.req.text();
  if (!rawText || rawText.trim().length === 0) {
    return jsonError(c, 400, "Request body must not be empty");
  }
  if (new TextEncoder().encode(rawText).byteLength > MAX_DATASET_PAYLOAD_SIZE) {
    return jsonError(
      c,
      413,
      `Dataset payload too large. Maximum size is ${MAX_DATASET_PAYLOAD_SIZE} bytes`,
    );
  }

  let body: ReturnType<typeof parseDatasetUpdateBody>;
  try {
    body = parseDatasetUpdateBody(rawText);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid dataset body";
    await trackHttpEvent(c, {
      type: "dataset_update_failed",
      route,
      requestId,
      auth,
      metadata: {
        failure_reason: "invalid_body",
        status_code: 400,
        dataset_name: validatedName,
      },
    });
    return jsonError(c, 400, message);
  }

  const datasetBytes = new TextEncoder().encode(JSON.stringify(body.data)).byteLength;
  try {
    await c.env.runMutation(internal.datasets.updateDatasetInWorkspace, {
      name: validatedName,
      workspaceId: auth.workspaceDbId,
      title: body.title,
      data: body.data,
      byteSize: datasetBytes,
    });
  } catch (error) {
    const code = getConvexErrorCode(error);
    if (code === "NOT_FOUND") {
      await trackHttpEvent(c, {
        type: "dataset_update_failed",
        route,
        requestId,
        auth,
        metadata: {
          failure_reason: "not_found",
          status_code: 404,
          dataset_name: validatedName,
        },
      });
      return jsonError(c, 404, "Dataset not found");
    }
    throw error;
  }

  await trackHttpEvent(c, {
    type: "dataset_updated",
    route,
    requestId,
    auth,
    metadata: {
      dataset_name: validatedName,
      dataset_bytes: datasetBytes,
    },
  });

  const response = c.json(
    {
      id: validatedName,
      name: validatedName,
      url: datasetUrl(process.env.CONVEX_SITE_URL || "", auth.workspaceId, validatedName),
      updated: true,
    },
    200,
  );
  await trackApiRequestCompleted(c, {
    route,
    requestId,
    startedAt,
    statusCode: response.status,
    auth,
  });
  return response;
});

// --- DELETE /v1/datasets/:name ---
app.delete("/v1/datasets/:name", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/v1/datasets/:name";
  const name = c.req.param("name") as string;

  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Unauthorized");
  }

  if (auth.workspaceStatus !== "active") {
    await trackHttpEvent(c, {
      type: "claim_required_blocked",
      route,
      requestId,
      auth,
      forwardToPostHog: false,
    });
    return claimRequiredResponse(c);
  }

  let validatedName: string;
  try {
    validatedName = validateDatasetName(name);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid dataset name";
    return jsonError(c, 400, message);
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  try {
    await c.env.runMutation(internal.datasets.softDeleteDatasetInWorkspace, {
      name: validatedName,
      workspaceId: auth.workspaceDbId,
    });
  } catch (error) {
    const code = getConvexErrorCode(error);
    if (code === "NOT_FOUND") {
      await trackHttpEvent(c, {
        type: "dataset_delete_failed",
        route,
        requestId,
        auth,
        metadata: {
          failure_reason: "not_found",
          status_code: 404,
          dataset_name: validatedName,
        },
      });
      return jsonError(c, 404, "Dataset not found");
    }
    throw error;
  }

  await trackHttpEvent(c, {
    type: "dataset_deleted",
    route,
    requestId,
    auth,
    metadata: { dataset_name: validatedName },
  });

  const response = c.json({ name: validatedName, deleted: true }, 200);
  await trackApiRequestCompleted(c, {
    route,
    requestId,
    startedAt,
    statusCode: response.status,
    auth,
  });
  return response;
});

// --- POST /v1/csv-files ---
app.post("/v1/csv-files", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/v1/csv-files";

  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Unauthorized");
  }

  if (auth.workspaceStatus !== "active") {
    await trackHttpEvent(c, {
      type: "claim_required_blocked",
      route,
      requestId,
      auth,
      forwardToPostHog: false,
    });
    return claimRequiredResponse(c);
  }

  const contentType = c.req.header("Content-Type");
  if (!isCsvContentType(contentType)) {
    return jsonError(c, 415, "Content-Type must be text/csv");
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  const rawText = await c.req.text();
  if (!rawText || rawText.trim().length === 0) {
    return jsonError(c, 400, "Request body must not be empty");
  }

  const byteSize = new TextEncoder().encode(rawText).byteLength;
  if (byteSize > MAX_CSV_FILE_SIZE) {
    return jsonError(
      c,
      413,
      `CSV payload too large. Maximum size is ${MAX_CSV_FILE_SIZE} bytes`,
    );
  }

  const csvFileId = generateCsvFileId();
  const title = c.req.header("X-CSV-Title") || undefined;

  await c.env.runMutation(internal.csvFiles.createCsvFile, {
    csvFileId,
    ownerId: auth.userId,
    workspaceId: auth.workspaceDbId,
    title,
    content: rawText,
    byteSize,
  });

  await trackHttpEvent(c, {
    type: "csv_file_created",
    route,
    requestId,
    auth,
    artifactId: csvFileId,
    metadata: {
      content_type: "text/csv",
      request_bytes: byteSize,
    },
  });

  const response = c.json(
    {
      id: csvFileId,
      url: csvFileUrl(process.env.CONVEX_SITE_URL || "", csvFileId),
      contentType: "text/csv",
      size: byteSize,
    },
    201,
  );
  await trackApiRequestCompleted(c, {
    route,
    requestId,
    startedAt,
    statusCode: response.status,
    auth,
    artifactId: csvFileId,
    metadata: { request_bytes: byteSize },
  });
  return response;
});

// --- POST /v1/artifacts ---
app.post("/v1/artifacts", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/v1/artifacts";
  let requestBytes = 0;

  // 1. Authenticate
  const auth = await authenticateBearer(c);
  if (!auth) {
    const response = jsonError(c, 401, "Unauthorized");
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: response.status,
      metadata: { request_bytes: requestBytes },
    });
    return response;
  }

  // 2–4. Resolve body (text/html pass-through or application/json → render)
  const result = await resolveHtmlBody(c);
  if ("error" in result) {
    await trackHttpEvent(c, {
      type: "artifact_create_failed",
      route,
      requestId,
      auth,
      metadata: {
        failure_reason: "invalid_body",
        status_code: result.error.status,
      },
    });
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: result.error.status,
      auth,
      metadata: { request_bytes: requestBytes },
    });
    return result.error;
  }
  const body = result.html;
  requestBytes = body.byteLength;
  const title = c.req.header("X-Artifact-Title") || undefined;
  const requestHash = await hashString(
    JSON.stringify({
      title: title ?? null,
      html: toHex(body),
    }),
  );
  const replay = await getIdempotentResponse(
    c,
    { scopeKind: "workspace", scopeId: auth.workspaceId },
    requestHash,
  );
  if (replay) {
    return replay;
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) {
    await trackHttpEvent(c, {
      type: "rate_limit_hit",
      route,
      requestId,
      auth,
      forwardToPostHog: false,
      metadata: {
        rate_limit_scope: "api_key",
        status_code: rateLimited.status,
      },
    });
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: rateLimited.status,
      auth,
      metadata: { request_bytes: requestBytes },
    });
    return rateLimited;
  }

  if (auth.workspaceStatus === "unclaimed") {
    const usage = await c.env.runQuery(internal.workspaces.getWorkspaceUsage, {
      workspaceDbId: auth.workspaceDbId,
    });
    if (usage.activeArtifacts + usage.activeImages >= SANDBOX_ACTIVE_PUBLISHABLE_LIMIT) {
      const response = jsonError(
        c,
        402,
        "Sandbox limit reached. Claim this workspace to keep going.",
      );
      await trackApiRequestCompleted(c, {
        route,
        requestId,
        startedAt,
        statusCode: response.status,
        auth,
        metadata: buildArtifactPayloadMetadata(requestBytes),
      });
      return response;
    }
  }

  // 5. Generate artifact ID
  const artifactId = generateArtifactId();

  // 6. Store HTML blob in file storage
  const blob = new Blob([body], { type: "text/html" });
  const storageId = await c.env.storage.store(blob);

  // 7. Compute expiresAt for free users
  const expiresAt =
    auth.plan === "pro" ? undefined : Date.now() + FREE_TIER_TTL_MS;

  // 8. Create artifact record with transactional quota check.
  //    If the mutation fails (quota exceeded or other error), clean up the stored blob.
  let createError: unknown = null;
  let createState:
    | {
        isFirstArtifactCreated: boolean;
      }
    | null = null;
  try {
    createState = await c.env.runMutation(internal.artifacts.createArtifact, {
      artifactId,
      ownerId: auth.userId,
      workspaceId: auth.workspaceDbId,
      storageId,
      title,
      byteSize: requestBytes,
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
      await trackHttpEvent(c, {
        type: "paywall_hit",
        route,
        requestId,
        auth,
        metadata: {
          paywall_reason: "free_tier_limit",
          ...buildArtifactPayloadMetadata(requestBytes),
        },
      });
      await trackHttpEvent(c, {
        type: "artifact_create_failed",
        route,
        requestId,
        auth,
        metadata: {
          failure_reason: "quota_exceeded",
          status_code: 402,
          ...buildArtifactPayloadMetadata(requestBytes),
        },
      });
      const response = jsonError(
        c,
        402,
        quotaExceededMessage("artifacts"),
      );
      await trackApiRequestCompleted(c, {
        route,
        requestId,
        startedAt,
        statusCode: response.status,
        auth,
        metadata: buildArtifactPayloadMetadata(requestBytes),
      });
      return response;
    }

    await trackHttpEvent(c, {
      type: "artifact_create_failed",
      route,
      requestId,
      auth,
      metadata: {
        failure_reason: "internal_error",
        status_code: 500,
        ...buildArtifactPayloadMetadata(requestBytes),
      },
    });
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: 500,
      auth,
      metadata: buildArtifactPayloadMetadata(requestBytes),
    });
    // Re-throw unknown errors
    throw createError;
  }

  // 9. Emit artifact_created event
  await trackHttpEvent(c, {
    type: "artifact_created",
    route,
    requestId,
    auth,
    artifactId,
    metadata: buildArtifactPayloadMetadata(requestBytes),
  });

  if (createState?.isFirstArtifactCreated) {
    await trackHttpEvent(c, {
      type: "first_artifact_created",
      route,
      requestId,
      auth,
      artifactId,
      metadata: buildArtifactPayloadMetadata(requestBytes),
    });
  }

  // 10. Return success response
  const siteUrl = process.env.CONVEX_SITE_URL || "";
  const url = artifactUrl(siteUrl, artifactId, title);
  const response = c.json({ id: artifactId, url }, 201);
  await trackApiRequestCompleted(c, {
    route,
    requestId,
    startedAt,
    statusCode: response.status,
    auth,
    artifactId,
    metadata: buildArtifactPayloadMetadata(requestBytes),
  });
  return await storeIdempotentJsonResponse(
    c,
    { scopeKind: "workspace", scopeId: auth.workspaceId },
    requestHash,
    response,
  );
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
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/v1/artifacts/:id";
  let requestBytes = 0;

  // 1. Authenticate
  const auth = await authenticateBearer(c);
  if (!auth) {
    const response = jsonError(c, 401, "Unauthorized");
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: response.status,
      metadata: { request_bytes: requestBytes },
    });
    return response;
  }

  // 1b. Check per-API-key rate limit
  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) {
    await trackHttpEvent(c, {
      type: "rate_limit_hit",
      route,
      requestId,
      auth,
      forwardToPostHog: false,
      metadata: {
        rate_limit_scope: "api_key",
        status_code: rateLimited.status,
      },
    });
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: rateLimited.status,
      auth,
      metadata: { request_bytes: requestBytes },
    });
    return rateLimited;
  }

  // 2–4. Resolve body (text/html pass-through or application/json → render)
  const result = await resolveHtmlBody(c);
  if ("error" in result) {
    await trackHttpEvent(c, {
      type: "artifact_update_failed",
      route,
      requestId,
      auth,
      metadata: {
        failure_reason: "invalid_body",
        status_code: result.error.status,
      },
    });
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: result.error.status,
      auth,
      metadata: { request_bytes: requestBytes },
    });
    return result.error;
  }
  const body = result.html;
  requestBytes = body.byteLength;

  const artifactId = c.req.param("id") as string;

  // 5. Store new HTML blob in file storage
  const blob = new Blob([body], { type: "text/html" });
  const newStorageId = await c.env.storage.store(blob);

  // 5b. Read optional title from header
  const title = c.req.header("X-Artifact-Title") || undefined;

  // 6. Update artifact record (validates ownership and not-deleted in mutation)
  let updateError: unknown = null;
  try {
    await c.env.runMutation(internal.artifacts.updateArtifactInWorkspace, {
      artifactId,
      workspaceId: auth.workspaceDbId,
      newStorageId,
      title,
      byteSize: requestBytes,
    });
  } catch (error: unknown) {
    updateError = error;
  }

  if (updateError !== null) {
    // Clean up the new blob if the mutation failed
    await c.env.storage.delete(newStorageId);

    const code = getConvexErrorCode(updateError);
    if (code === "NOT_FOUND") {
      await trackHttpEvent(c, {
        type: "artifact_update_failed",
        route,
        requestId,
        auth,
        artifactId,
        metadata: {
          failure_reason: "not_found",
          status_code: 404,
          ...buildArtifactPayloadMetadata(requestBytes),
        },
      });
      const response = jsonError(c, 404, "Artifact not found");
      await trackApiRequestCompleted(c, {
        route,
        requestId,
        startedAt,
        statusCode: response.status,
        auth,
        artifactId,
        metadata: buildArtifactPayloadMetadata(requestBytes),
      });
      return response;
    }
    if (code === "FORBIDDEN") {
      await trackHttpEvent(c, {
        type: "artifact_update_failed",
        route,
        requestId,
        auth,
        artifactId,
        metadata: {
          failure_reason: "forbidden",
          status_code: 403,
          ...buildArtifactPayloadMetadata(requestBytes),
        },
      });
      const response = jsonError(c, 403, "Forbidden");
      await trackApiRequestCompleted(c, {
        route,
        requestId,
        startedAt,
        statusCode: response.status,
        auth,
        artifactId,
        metadata: buildArtifactPayloadMetadata(requestBytes),
      });
      return response;
    }
    await trackHttpEvent(c, {
      type: "artifact_update_failed",
      route,
      requestId,
      auth,
      artifactId,
      metadata: {
        failure_reason: "internal_error",
        status_code: 500,
        ...buildArtifactPayloadMetadata(requestBytes),
      },
    });
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: 500,
      auth,
      artifactId,
      metadata: buildArtifactPayloadMetadata(requestBytes),
    });
    throw updateError;
  }

  // 7. Emit artifact_updated event
  await trackHttpEvent(c, {
    type: "artifact_updated",
    route,
    requestId,
    auth,
    artifactId,
    metadata: buildArtifactPayloadMetadata(requestBytes),
  });

  // 8. Return success response
  const siteUrl = process.env.CONVEX_SITE_URL || "";
  const url = artifactUrl(siteUrl, artifactId, title);
  const response = c.json({ id: artifactId, url, updated: true }, 200);
  await trackApiRequestCompleted(c, {
    route,
    requestId,
    startedAt,
    statusCode: response.status,
    auth,
    artifactId,
    metadata: buildArtifactPayloadMetadata(requestBytes),
  });
  return response;
});

// --- GET /v1/artifacts — List caller's artifacts ---
app.get("/v1/artifacts", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/v1/artifacts";
  // 1. Authenticate
  const auth = await authenticateBearer(c);
  if (!auth) {
    const response = jsonError(c, 401, "Unauthorized");
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: response.status,
    });
    return response;
  }

  // 1b. Check per-API-key rate limit
  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) {
    await trackHttpEvent(c, {
      type: "rate_limit_hit",
      route,
      requestId,
      auth,
      forwardToPostHog: false,
      metadata: {
        rate_limit_scope: "api_key",
        status_code: rateLimited.status,
      },
    });
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: rateLimited.status,
      auth,
    });
    return rateLimited;
  }

  // 2. Query user's active artifacts
  const artifacts = await c.env.runQuery(internal.artifacts.listWorkspaceArtifacts, {
    workspaceId: auth.workspaceDbId,
  });

  // 3. Build response with public URLs
  const siteUrl = process.env.CONVEX_SITE_URL || "";
  const result = artifacts.map((a: (typeof artifacts)[number]) => ({
    id: a.artifactId,
    title: a.title ?? null,
    url: artifactUrl(siteUrl, a.artifactId, a.title),
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
  }));

  const response = c.json(result, 200);
  await trackApiRequestCompleted(c, {
    route,
    requestId,
    startedAt,
    statusCode: response.status,
    auth,
    metadata: {
      artifact_count: result.length,
    },
  });
  return response;
});

// --- DELETE /v1/artifacts/:id — Soft-delete artifact ---
app.delete("/v1/artifacts/:id", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const route = "/v1/artifacts/:id";
  // 1. Authenticate
  const auth = await authenticateBearer(c);
  if (!auth) {
    const response = jsonError(c, 401, "Unauthorized");
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: response.status,
    });
    return response;
  }

  // 1b. Check per-API-key rate limit
  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) {
    await trackHttpEvent(c, {
      type: "rate_limit_hit",
      route,
      requestId,
      auth,
      forwardToPostHog: false,
      metadata: {
        rate_limit_scope: "api_key",
        status_code: rateLimited.status,
      },
    });
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: rateLimited.status,
      auth,
    });
    return rateLimited;
  }

  const artifactId = c.req.param("id") as string;

  // 2. Soft-delete artifact (validates ownership and not-already-deleted in mutation)
  let deleteError: unknown = null;
  try {
    await c.env.runMutation(internal.artifacts.softDeleteArtifactInWorkspace, {
      artifactId,
      workspaceId: auth.workspaceDbId,
    });
  } catch (error: unknown) {
    deleteError = error;
  }

  if (deleteError !== null) {
    const code = getConvexErrorCode(deleteError);
    if (code === "NOT_FOUND") {
      await trackHttpEvent(c, {
        type: "artifact_delete_failed",
        route,
        requestId,
        auth,
        artifactId,
        metadata: {
          failure_reason: "not_found",
          status_code: 404,
        },
      });
      const response = jsonError(c, 404, "Artifact not found");
      await trackApiRequestCompleted(c, {
        route,
        requestId,
        startedAt,
        statusCode: response.status,
        auth,
        artifactId,
      });
      return response;
    }
    if (code === "FORBIDDEN") {
      await trackHttpEvent(c, {
        type: "artifact_delete_failed",
        route,
        requestId,
        auth,
        artifactId,
        metadata: {
          failure_reason: "forbidden",
          status_code: 403,
        },
      });
      const response = jsonError(c, 403, "Forbidden");
      await trackApiRequestCompleted(c, {
        route,
        requestId,
        startedAt,
        statusCode: response.status,
        auth,
        artifactId,
      });
      return response;
    }
    await trackHttpEvent(c, {
      type: "artifact_delete_failed",
      route,
      requestId,
      auth,
      artifactId,
      metadata: {
        failure_reason: "internal_error",
        status_code: 500,
      },
    });
    await trackApiRequestCompleted(c, {
      route,
      requestId,
      startedAt,
      statusCode: 500,
      auth,
      artifactId,
    });
    throw deleteError;
  }

  // 3. Emit artifact_deleted event
  await trackHttpEvent(c, {
    type: "artifact_deleted",
    route,
    requestId,
    auth,
    artifactId,
  });

  // 4. Return success response
  const response = c.json({ id: artifactId, deleted: true }, 200);
  await trackApiRequestCompleted(c, {
    route,
    requestId,
    startedAt,
    statusCode: response.status,
    auth,
    artifactId,
  });
  return response;
});

// ==========================================================================
// App endpoints — multi-page app hosting
// ==========================================================================

function appUrl(appId: string): string {
  return `${getFrontendUrl()}/app/${appId}`;
}

// --- POST /v1/apps — Create an app ---
app.post("/v1/apps", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);

  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Missing or invalid Authorization header");
  }

  if (auth.workspaceStatus !== "active") {
    await trackHttpEvent(c, {
      type: "claim_required_blocked",
      route: "/v1/apps",
      requestId,
      auth,
      forwardToPostHog: false,
    });
    return claimRequiredResponse(c);
  }

  // Parse JSON body
  const rawText = await c.req.text();
  if (!rawText || rawText.trim().length === 0) {
    return jsonError(c, 400, "Request body must not be empty");
  }

  let spec: ReturnType<typeof validateAppSpec>;
  try {
    spec = parseAndValidateAppSpec(rawText);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid app spec";
    return jsonError(c, 400, message);
  }

  // Size check
  const specBytes = new TextEncoder().encode(rawText);
  if (specBytes.byteLength > MAX_APP_SPEC_SIZE) {
    return jsonError(c, 413, `App spec too large. Maximum size is ${MAX_APP_SPEC_SIZE} bytes`);
  }

  const title =
    c.req.header("X-Artifact-Title") ??
    (typeof spec.metadata?.title === "string" ? spec.metadata.title : undefined);
  const requestHash = await hashString(
    JSON.stringify({
      title: title ?? null,
      spec: rawText,
    }),
  );
  const replay = await getIdempotentResponse(
    c,
    { scopeKind: "workspace", scopeId: auth.workspaceId },
    requestHash,
  );
  if (replay) {
    return replay;
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  const appId = generateAppId();
  const expiresAt = auth.plan === "free" ? Date.now() + FREE_TIER_TTL_MS : undefined;

  try {
    const { isFirstAppCreated } = await c.env.runMutation(
      internal.apps.createApp,
      {
        appId,
        ownerId: auth.userId,
        workspaceId: auth.workspaceDbId,
        spec,
        title,
        byteSize: specBytes.byteLength,
        expiresAt,
        plan: auth.plan,
      },
    );

    const routes = Object.keys(spec.routes);

    await trackHttpEvent(c, {
      type: "app_created",
      route: "/v1/apps",
      requestId,
      auth,
      artifactId: appId,
      forwardToPostHog: true,
      metadata: { routes_count: routes.length, spec_size_bytes: specBytes.byteLength },
    });

    if (isFirstAppCreated) {
      await trackHttpEvent(c, {
        type: "first_app_created",
        route: "/v1/apps",
        requestId,
        auth,
        artifactId: appId,
        forwardToPostHog: true,
      });
    }

    await trackApiRequestCompleted(c, {
      route: "/v1/apps",
      requestId,
      startedAt,
      statusCode: 201,
      auth,
      artifactId: appId,
    });

    return await storeIdempotentJsonResponse(
      c,
      { scopeKind: "workspace", scopeId: auth.workspaceId },
      requestHash,
      c.json({ id: appId, url: appUrl(appId), routes }, 201),
    );
  } catch (error) {
    if (isQuotaExceededError(error)) {
      await trackHttpEvent(c, {
        type: "paywall_hit",
        route: "/v1/apps",
        requestId,
        auth,
        metadata: { paywall_reason: "free_tier_limit" },
      });
      await trackHttpEvent(c, {
        type: "app_create_failed",
        route: "/v1/apps",
        requestId,
        auth,
        metadata: { failure_reason: "quota_exceeded" },
      });
      return jsonError(
        c,
        402,
        quotaExceededMessage("items"),
      );
    }
    throw error;
  }
});

// --- GET /v1/apps — List user's apps ---
app.get("/v1/apps", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);

  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Missing or invalid Authorization header");
  }

  if (auth.workspaceStatus !== "active") {
    await trackHttpEvent(c, {
      type: "claim_required_blocked",
      route: "/v1/apps",
      requestId,
      auth,
      forwardToPostHog: false,
    });
    return claimRequiredResponse(c);
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  const apps = await c.env.runQuery(internal.apps.listWorkspaceApps, {
    workspaceId: auth.workspaceDbId,
  });

  const response = apps.map((a) => ({
    id: a.appId,
    title: a.title,
    url: appUrl(a.appId),
    routes: a.routes,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
  }));

  await trackApiRequestCompleted(c, {
    route: "/v1/apps",
    requestId,
    startedAt,
    statusCode: 200,
    auth,
  });

  return c.json(response, 200);
});

// --- PUT /v1/apps/:id — Update an app ---
app.put("/v1/apps/:id", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const appId = c.req.param("id") as string;

  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Missing or invalid Authorization header");
  }

  if (auth.workspaceStatus !== "active") {
    await trackHttpEvent(c, {
      type: "claim_required_blocked",
      route: "/v1/apps/:id",
      requestId,
      auth,
      forwardToPostHog: false,
    });
    return claimRequiredResponse(c);
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  const rawText = await c.req.text();
  if (!rawText || rawText.trim().length === 0) {
    return jsonError(c, 400, "Request body must not be empty");
  }

  let spec: ReturnType<typeof validateAppSpec>;
  try {
    spec = parseAndValidateAppSpec(rawText);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid app spec";
    return jsonError(c, 400, message);
  }

  const specBytes = new TextEncoder().encode(rawText);
  if (specBytes.byteLength > MAX_APP_SPEC_SIZE) {
    return jsonError(c, 413, `App spec too large. Maximum size is ${MAX_APP_SPEC_SIZE} bytes`);
  }

  const title =
    c.req.header("X-Artifact-Title") ??
    (typeof spec.metadata?.title === "string" ? spec.metadata.title : undefined);

  try {
    await c.env.runMutation(internal.apps.updateAppInWorkspace, {
      appId,
      workspaceId: auth.workspaceDbId,
      spec,
      title,
      byteSize: specBytes.byteLength,
    });

    await trackHttpEvent(c, {
      type: "app_updated",
      route: "/v1/apps/:id",
      requestId,
      auth,
      artifactId: appId,
      metadata: { spec_size_bytes: specBytes.byteLength },
    });

    await trackApiRequestCompleted(c, {
      route: "/v1/apps/:id",
      requestId,
      startedAt,
      statusCode: 200,
      auth,
      artifactId: appId,
    });

    return c.json({ id: appId, url: appUrl(appId), updated: true }, 200);
  } catch (error) {
    const code = getConvexErrorCode(error);
    if (code === "NOT_FOUND") {
      return jsonError(c, 404, "App not found");
    }
    if (code === "FORBIDDEN") {
      return jsonError(c, 403, "Forbidden");
    }
    throw error;
  }
});

// --- DELETE /v1/apps/:id — Soft-delete an app ---
app.delete("/v1/apps/:id", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);
  const appId = c.req.param("id") as string;

  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Missing or invalid Authorization header");
  }

  if (auth.workspaceStatus !== "active") {
    await trackHttpEvent(c, {
      type: "claim_required_blocked",
      route: "/v1/apps/:id",
      requestId,
      auth,
      forwardToPostHog: false,
    });
    return claimRequiredResponse(c);
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  try {
    await c.env.runMutation(internal.apps.softDeleteAppInWorkspace, {
      appId,
      workspaceId: auth.workspaceDbId,
    });

    await trackHttpEvent(c, {
      type: "app_deleted",
      route: "/v1/apps/:id",
      requestId,
      auth,
      artifactId: appId,
    });

    await trackApiRequestCompleted(c, {
      route: "/v1/apps/:id",
      requestId,
      startedAt,
      statusCode: 200,
      auth,
      artifactId: appId,
    });

    return c.json({ id: appId, deleted: true }, 200);
  } catch (error) {
    const code = getConvexErrorCode(error);
    if (code === "NOT_FOUND") {
      return jsonError(c, 404, "App not found");
    }
    if (code === "FORBIDDEN") {
      return jsonError(c, 403, "Forbidden");
    }
    throw error;
  }
});

// ==========================================================================
// Catalog endpoints — AI DX
// ==========================================================================

// --- GET /v1/catalog/prompt — AI system prompt for spec generation ---
app.get("/v1/catalog/prompt", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);

  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Missing or invalid Authorization header");
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  const prompt = catalogPrompt();

  await trackApiRequestCompleted(c, {
    route: "/v1/catalog/prompt",
    requestId,
    startedAt,
    statusCode: 200,
    auth,
  });

  return c.text(prompt, 200);
});

// --- GET /v1/catalog/schema — JSON Schema for structured output APIs ---
app.get("/v1/catalog/schema", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);

  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Missing or invalid Authorization header");
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  const strict = c.req.query("strict") === "true";
  const schema = catalogJsonSchema({ strict });

  await trackApiRequestCompleted(c, {
    route: "/v1/catalog/schema",
    requestId,
    startedAt,
    statusCode: 200,
    auth,
  });

  return c.json(schema, 200);
});

// --- GET /v1/catalog/components — List available component types ---
app.get("/v1/catalog/components", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);

  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Missing or invalid Authorization header");
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  const componentList = catalog.componentNames.map((name) => ({
    type: name,
    isVoid: ["img", "input", "br", "hr", "source"].includes(name),
  }));

  await trackApiRequestCompleted(c, {
    route: "/v1/catalog/components",
    requestId,
    startedAt,
    statusCode: 200,
    auth,
  });

  return c.json({ components: componentList, count: componentList.length }, 200);
});

// --- GET /v1/apps/catalog/prompt — AI system prompt for NextAppSpec generation ---
app.get("/v1/apps/catalog/prompt", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);

  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Missing or invalid Authorization header");
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  const prompt = appCatalogPrompt();

  await trackApiRequestCompleted(c, {
    route: "/v1/apps/catalog/prompt",
    requestId,
    startedAt,
    statusCode: 200,
    auth,
  });

  return c.text(prompt, 200);
});

// --- GET /v1/apps/catalog/schema — JSON Schema for NextAppSpec structured output ---
app.get("/v1/apps/catalog/schema", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);

  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Missing or invalid Authorization header");
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  const strict = c.req.query("strict") === "true";
  const schema = appCatalogJsonSchema({ strict });

  await trackApiRequestCompleted(c, {
    route: "/v1/apps/catalog/schema",
    requestId,
    startedAt,
    statusCode: 200,
    auth,
  });

  return c.json(schema, 200);
});

// --- GET /v1/apps/catalog/components — List available Next app component types ---
app.get("/v1/apps/catalog/components", async (c: AppContext) => {
  const startedAt = Date.now();
  const requestId = getRequestId(c);

  const auth = await authenticateBearer(c);
  if (!auth) {
    return jsonError(c, 401, "Missing or invalid Authorization header");
  }

  const rateLimited = await checkApiKeyRateLimit(c, auth.apiKeyHash, auth.plan);
  if (rateLimited) return rateLimited;

  const componentList = listAppCatalogComponents();

  await trackApiRequestCompleted(c, {
    route: "/v1/apps/catalog/components",
    requestId,
    startedAt,
    statusCode: 200,
    auth,
  });

  return c.json({ components: componentList, count: componentList.length }, 200);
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

// --- MCP (Model Context Protocol) remote server ---
// See convex/mcp/server.ts and docs/MCP.md.
app.post("/mcp", async (c: AppContext) => handleMcpPost(c));
app.get("/mcp", async (c: AppContext) => handleMcpGet(c));
app.options("/mcp", (c: AppContext) => handleMcpOptions(c));

// --- MCP OAuth 2.1 adapter ---
// Metadata (RFC 9728 protected-resource, RFC 8414 auth-server).
app.get("/.well-known/oauth-protected-resource", (c: AppContext) =>
  handleProtectedResourceMetadata(c),
);
app.get("/.well-known/oauth-authorization-server", (c: AppContext) =>
  handleAuthorizationServerMetadata(c),
);
// RFC 7591 Dynamic Client Registration.
app.post("/oauth/register", (c: AppContext) => handleClientRegistration(c));
// Token + revocation endpoints.
app.post("/oauth/token", (c: AppContext) => handleTokenEndpoint(c));
app.post("/oauth/revoke", (c: AppContext) => handleRevokeEndpoint(c));
// CORS preflight for the browser-initiated ones (DCR, token).
app.options("/oauth/*", (c: AppContext) => {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400",
    },
  });
});

// --- POST /admin/mcp/seed-test-token — mint a disposable MCP bearer for E2E ---
// Gated by ADMIN_SECRET. The plaintext token is returned once and never
// stored in the clear. See docs/mcp-testing.md.
app.post("/admin/mcp/seed-test-token", async (c: AppContext) => {
  if (!validateAdminSecret(c)) {
    return jsonError(c, 401, "Unauthorized");
  }
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return jsonError(c, 400, "Request body must be JSON");
  }
  const email =
    typeof body.email === "string" ? body.email : "e2e@example.com";
  const clientName =
    typeof body.client_name === "string" ? body.client_name : undefined;
  const plan = body.plan === "free" ? "free" : "pro";

  const audience = `${process.env.CONVEX_SITE_URL ?? ""}/mcp`;
  const result = await c.env.runMutation(
    internal.mcp.testing.seedTestToken,
    { email, clientName, plan, audience },
  );
  return c.json(
    {
      access_token: result.accessToken,
      user_id: result.userId,
      workspace_id: result.workspaceId,
      client_id: result.clientId,
      mcp_url: audience,
    },
    200,
  );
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
