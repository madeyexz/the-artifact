import { defineSchema, defineTable } from "convex/server";
import { authTables } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { rateLimitTables } from "convex-helpers/server/rateLimit";

/**
 * Shared event type union validator. Used in both the events table schema
 * and the trackEvent mutation args to avoid duplication.
 */
export const eventTypeValidator = v.union(
  v.literal("signup_verified"),
  v.literal("api_key_issued"),
  v.literal("api_key_regenerated"),
  v.literal("workspace_created"),
  v.literal("workspace_claimed"),
  v.literal("workspace_claim_failed"),
  v.literal("claim_required_blocked"),
  v.literal("artifact_created"),
  v.literal("first_artifact_created"),
  v.literal("artifact_updated"),
  v.literal("artifact_viewed"),
  v.literal("first_artifact_viewed"),
  v.literal("artifact_view_failed"),
  v.literal("paywall_hit"),
  v.literal("plan_upgraded"),
  v.literal("artifact_deleted"),
  v.literal("artifact_takedown"),
  v.literal("artifact_create_failed"),
  v.literal("artifact_update_failed"),
  v.literal("artifact_delete_failed"),
  v.literal("checkout_started"),
  v.literal("billing_portal_opened"),
  v.literal("subscription_cancelled"),
  v.literal("api_request_completed"),
  v.literal("rate_limit_hit"),
  v.literal("abuse_report_submitted"),
  v.literal("app_created"),
  v.literal("first_app_created"),
  v.literal("app_updated"),
  v.literal("app_viewed"),
  v.literal("app_view_failed"),
  v.literal("app_deleted"),
  v.literal("app_create_failed"),
  v.literal("app_update_failed"),
  v.literal("app_delete_failed"),
  v.literal("image_created"),
  v.literal("image_deleted"),
  v.literal("image_viewed"),
  v.literal("image_view_failed"),
  v.literal("image_create_failed"),
  v.literal("image_delete_failed"),
  v.literal("dataset_created"),
  v.literal("dataset_updated"),
  v.literal("dataset_deleted"),
  v.literal("dataset_viewed"),
  v.literal("dataset_view_failed"),
  v.literal("dataset_create_failed"),
  v.literal("dataset_update_failed"),
  v.literal("dataset_delete_failed"),
  v.literal("csv_file_created"),
  v.literal("csv_file_updated"),
  v.literal("csv_file_deleted"),
  v.literal("csv_file_viewed"),
  v.literal("csv_file_view_failed"),
  v.literal("csv_file_create_failed"),
  v.literal("csv_file_update_failed"),
  v.literal("csv_file_delete_failed"),
  v.literal("mcp_oauth_client_registered"),
  v.literal("mcp_token_issued"),
  v.literal("mcp_token_revoked"),
  v.literal("mcp_tool_invoked"),
);

export default defineSchema({
  ...authTables,
  ...rateLimitTables,
  users: defineTable({
    name: v.optional(v.string()),
    image: v.optional(v.string()),
    email: v.optional(v.string()),
    emailVerificationTime: v.optional(v.number()),
    phone: v.optional(v.string()),
    phoneVerificationTime: v.optional(v.number()),
    isAnonymous: v.optional(v.boolean()),
    tokenIdentifier: v.optional(v.string()),
    apiKeyHash: v.optional(v.string()),
    plan: v.optional(v.union(v.literal("free"), v.literal("pro"))),
    createdAt: v.optional(v.number()),
    updatedAt: v.optional(v.number()),
    emailVerifiedAt: v.optional(v.number()),
    magicLinkTokenHash: v.optional(v.string()),
    magicLinkExpiresAt: v.optional(v.number()),
    sessionToken: v.optional(v.string()),
    defaultWorkspaceId: v.optional(v.id("workspaces")),
  })
    .index("email", ["email"])
    .index("phone", ["phone"])
    .index("by_tokenIdentifier", ["tokenIdentifier"])
    .index("by_apiKeyHash", ["apiKeyHash"]),

  workspaces: defineTable({
    workspaceId: v.string(),
    name: v.optional(v.string()),
    status: v.union(v.literal("unclaimed"), v.literal("active")),
    ownerUserId: v.optional(v.id("users")),
    plan: v.union(
      v.literal("sandbox"),
      v.literal("free"),
      v.literal("pro"),
    ),
    claimTokenHash: v.optional(v.string()),
    claimExpiresAt: v.optional(v.number()),
    claimedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_workspaceId", ["workspaceId"])
    .index("by_ownerUserId", ["ownerUserId"])
    .index("by_claimTokenHash", ["claimTokenHash"]),

  workspaceKeys: defineTable({
    workspaceId: v.id("workspaces"),
    name: v.string(),
    apiKeyHash: v.string(),
    createdAt: v.number(),
    revokedAt: v.optional(v.number()),
  })
    .index("by_workspaceId", ["workspaceId"])
    .index("by_apiKeyHash", ["apiKeyHash"]),

  idempotencyRequests: defineTable({
    scopeKind: v.union(v.literal("ip"), v.literal("workspace")),
    scopeId: v.string(),
    method: v.string(),
    path: v.string(),
    idempotencyKey: v.string(),
    requestHash: v.string(),
    responseStatus: v.number(),
    responseBody: v.string(),
    createdAt: v.number(),
    expiresAt: v.number(),
  }).index(
    "by_scopeKind_and_scopeId_and_method_and_path_and_idempotencyKey",
    ["scopeKind", "scopeId", "method", "path", "idempotencyKey"],
  ),

  artifacts: defineTable({
    artifactId: v.string(),
    ownerId: v.optional(v.id("users")),
    workspaceId: v.optional(v.id("workspaces")),
    storageId: v.id("_storage"),
    title: v.optional(v.string()),
    byteSize: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
    expiresAt: v.optional(v.number()),
    deletedAt: v.optional(v.number()),
    viewCount: v.number(),
    lastViewedAt: v.optional(v.number()),
  })
    .index("by_artifactId", ["artifactId"])
    .index("by_ownerId", ["ownerId"])
    .index("by_workspaceId", ["workspaceId"])
    .index("by_ownerId_and_deletedAt", ["ownerId", "deletedAt"]),

  apps: defineTable({
    appId: v.string(),
    ownerId: v.optional(v.id("users")),
    workspaceId: v.optional(v.id("workspaces")),
    spec: v.any(),
    title: v.optional(v.string()),
    byteSize: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
    expiresAt: v.optional(v.number()),
    deletedAt: v.optional(v.number()),
    viewCount: v.number(),
    lastViewedAt: v.optional(v.number()),
  })
    .index("by_appId", ["appId"])
    .index("by_ownerId", ["ownerId"])
    .index("by_workspaceId", ["workspaceId"])
    .index("by_ownerId_and_deletedAt", ["ownerId", "deletedAt"]),

  images: defineTable({
    imageId: v.string(),
    ownerId: v.optional(v.id("users")),
    workspaceId: v.optional(v.id("workspaces")),
    storageId: v.id("_storage"),
    contentType: v.string(),
    byteSize: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
    deletedAt: v.optional(v.number()),
    viewCount: v.number(),
    lastViewedAt: v.optional(v.number()),
  })
    .index("by_imageId", ["imageId"])
    .index("by_ownerId", ["ownerId"])
    .index("by_workspaceId", ["workspaceId"])
    .index("by_ownerId_and_deletedAt", ["ownerId", "deletedAt"]),

  datasets: defineTable({
    datasetId: v.string(),
    ownerId: v.optional(v.id("users")),
    workspaceId: v.id("workspaces"),
    name: v.string(),
    title: v.optional(v.string()),
    data: v.any(),
    byteSize: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
    deletedAt: v.optional(v.number()),
    viewCount: v.number(),
    lastViewedAt: v.optional(v.number()),
  })
    .index("by_datasetId", ["datasetId"])
    .index("by_workspaceId", ["workspaceId"])
    .index("by_workspaceId_and_name", ["workspaceId", "name"]),

  csvFiles: defineTable({
    csvFileId: v.string(),
    ownerId: v.optional(v.id("users")),
    workspaceId: v.id("workspaces"),
    title: v.optional(v.string()),
    content: v.string(),
    byteSize: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
    deletedAt: v.optional(v.number()),
    viewCount: v.number(),
    lastViewedAt: v.optional(v.number()),
  })
    .index("by_csvFileId", ["csvFileId"])
    .index("by_workspaceId", ["workspaceId"]),

  events: defineTable({
    type: eventTypeValidator,
    userId: v.optional(v.id("users")),
    artifactId: v.optional(v.string()),
    metadata: v.optional(v.any()),
    timestamp: v.number(),
  }),

  stripeWebhookEvents: defineTable({
    eventId: v.string(),
    eventType: v.string(),
    stripeCustomerId: v.optional(v.string()),
    stripeSubscriptionId: v.optional(v.string()),
    userId: v.optional(v.id("users")),
    processedAt: v.number(),
  }).index("by_eventId", ["eventId"]),

  abuseReports: defineTable({
    artifactId: v.string(),
    reporterEmail: v.string(),
    reason: v.string(),
    createdAt: v.number(),
  }).index("by_artifactId", ["artifactId"]),

  /**
   * Long-lived opaque bearer tokens minted by the MCP OAuth adapter.
   * Stored as SHA-256 hashes, never plaintext. Bind to one workspace at
   * time of issuance (see docs/MCP.md §5.5).
   */
  mcpTokens: defineTable({
    tokenHash: v.string(),
    userId: v.id("users"),
    workspaceId: v.id("workspaces"),
    clientId: v.string(),
    scopes: v.array(v.string()),
    audience: v.string(),
    createdAt: v.number(),
    expiresAt: v.number(),
    revokedAt: v.optional(v.number()),
    lastUsedAt: v.optional(v.number()),
  })
    .index("by_tokenHash", ["tokenHash"])
    .index("by_userId", ["userId"])
    .index("by_workspaceId", ["workspaceId"]),

  /**
   * OAuth 2.1 client registrations (RFC 7591 Dynamic Client Registration).
   * Each entry represents an MCP client (Claude, ChatGPT, etc.) that has
   * registered itself. Public clients only — PKCE is required, no secrets.
   */
  oauthClients: defineTable({
    clientId: v.string(),
    clientName: v.optional(v.string()),
    redirectUris: v.array(v.string()),
    createdAt: v.number(),
  }).index("by_clientId", ["clientId"]),

  /**
   * Short-lived authorization codes issued by /oauth/authorize.
   * One-time use, hashed, 10-minute TTL. See docs/MCP.md §5.5.
   */
  oauthCodes: defineTable({
    codeHash: v.string(),
    clientId: v.string(),
    userId: v.id("users"),
    workspaceId: v.id("workspaces"),
    redirectUri: v.string(),
    codeChallenge: v.string(),
    codeChallengeMethod: v.literal("S256"),
    audience: v.string(),
    scopes: v.array(v.string()),
    expiresAt: v.number(),
  }).index("by_codeHash", ["codeHash"]),
});
