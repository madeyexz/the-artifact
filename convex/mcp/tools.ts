import { ConvexError } from "convex/values";
import type { ActionCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import {
  FREE_TIER_TTL_MS,
  MAX_PAYLOAD_SIZE,
  generateArtifactId,
} from "../artifacts";
import { artifactUrl } from "../_lib/urlUtils";
import type { McpAuthContext } from "./auth";
import { SANDBOX_ACTIVE_PUBLISHABLE_LIMIT } from "../workspaces";

/**
 * MCP tool definitions for my-site.io (v0). See docs/MCP.md §6.
 *
 * User-facing names are page-centric (publish_page / get_page / ...) per
 * docs/MCP.md §10 decision #4 — internal IDs remain "artifact".
 */

export interface McpToolContent {
  content: Array<
    | { type: "text"; text: string }
    | { type: "resource"; resource: { uri: string; mimeType?: string; text?: string } }
  >;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: {
    title?: string;
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
    idempotentHint?: boolean;
  };
  handler: (
    ctx: ActionCtx,
    auth: McpAuthContext,
    args: unknown,
  ) => Promise<McpToolContent>;
}

function toolError(message: string): McpToolContent {
  return {
    content: [{ type: "text", text: message }],
    isError: true,
  };
}

function getSiteUrl(): string {
  return process.env.CONVEX_SITE_URL || "";
}

/**
 * Narrow validator for tool input records. MCP clients are meant to send
 * objects matching the inputSchema, but we never trust remote input.
 */
function requireObject(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ConvexError({
      code: "INVALID_ARGUMENT",
      message: "Tool arguments must be an object",
    });
  }
  return value as Record<string, unknown>;
}

function requireString(value: unknown, field: string, maxLength?: number): string {
  if (typeof value !== "string") {
    throw new ConvexError({
      code: "INVALID_ARGUMENT",
      message: `\`${field}\` must be a string`,
    });
  }
  if (maxLength !== undefined && value.length > maxLength) {
    throw new ConvexError({
      code: "INVALID_ARGUMENT",
      message: `\`${field}\` exceeds max length (${maxLength})`,
    });
  }
  return value;
}

function optionalString(value: unknown, field: string, maxLength?: number): string | undefined {
  if (value === undefined || value === null) return undefined;
  return requireString(value, field, maxLength);
}

/**
 * Extract the `code` string from a thrown ConvexError. Robust against two
 * known edge cases: ConvexError may not pass `instanceof` across module
 * boundaries, and its `data` field is sometimes a serialized JSON string
 * (see http.ts isQuotaExceededError comment for the rationale).
 */
function convexErrorCode(err: unknown): string | null {
  if (!(err instanceof Error)) return null;
  const data = (err as Error & { data?: unknown }).data;
  if (data === undefined) return null;
  let parsed: unknown = data;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return null;
    }
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const code = (parsed as Record<string, unknown>).code;
  return typeof code === "string" ? code : null;
}

// ---------------------------------------------------------------------------
// publish_page
// ---------------------------------------------------------------------------

const publishPage: McpToolDefinition = {
  name: "publish_page",
  description:
    "Publish an HTML page to a public URL on my-site.io. Returns the URL. " +
    "Free-tier pages expire after 24 hours; Pro plan pages are permanent. " +
    "Pass the full HTML document as the `html` argument.",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    properties: {
      html: {
        type: "string",
        description: "Full HTML document to publish (max 5 MB).",
        maxLength: MAX_PAYLOAD_SIZE,
      },
      title: {
        type: "string",
        description:
          "Optional human-readable title shown in the my-site.io dashboard. Also slugified into the URL.",
        maxLength: 200,
      },
    },
    required: ["html"],
  },
  annotations: {
    title: "Publish a page",
    destructiveHint: false,
    idempotentHint: false,
  },
  handler: async (ctx, auth, args) => {
    const input = requireObject(args);
    const html = requireString(input.html, "html", MAX_PAYLOAD_SIZE);
    const title = optionalString(input.title, "title", 200);

    if (html.length === 0) {
      return toolError("`html` is empty — nothing to publish.");
    }

    if (
      auth.workspaceStatus === "unclaimed" &&
      (await isSandboxLimitReached(ctx, auth))
    ) {
      return toolError(
        "Sandbox limit reached. Claim this workspace at my-site.io to keep publishing.",
      );
    }

    const bodyBytes = new TextEncoder().encode(html);
    const blob = new Blob([bodyBytes], { type: "text/html" });
    const storageId = await ctx.storage.store(blob);

    const artifactId = generateArtifactId();
    const expiresAt =
      auth.plan === "pro" ? undefined : Date.now() + FREE_TIER_TTL_MS;

    try {
      await ctx.runMutation(internal.artifacts.createArtifact, {
        artifactId,
        ownerId: auth.userId,
        workspaceId: auth.workspaceDbId,
        storageId,
        title,
        byteSize: bodyBytes.byteLength,
        expiresAt,
        plan: auth.plan,
      });
    } catch (err) {
      // Clean up the orphaned blob on any failure.
      await ctx.storage.delete(storageId);
      if (convexErrorCode(err) === "QUOTA_EXCEEDED") {
        return toolError(
          "Free-tier limit reached (3 active pages). Upgrade to Pro at https://my-site.io/ or delete an existing page first.",
        );
      }
      throw err;
    }

    const url = artifactUrl(getSiteUrl(), artifactId, title);
    const expiresLine = expiresAt
      ? `\nExpires: ${new Date(expiresAt).toISOString()} (free tier)`
      : "\nNever expires (Pro plan)";

    return {
      content: [
        {
          type: "text",
          text: `Published! URL: ${url}${expiresLine}`,
        },
      ],
      structuredContent: {
        pageId: artifactId,
        url,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
      },
    };
  },
};

async function isSandboxLimitReached(
  ctx: ActionCtx,
  auth: McpAuthContext,
): Promise<boolean> {
  const usage = await ctx.runQuery(internal.workspaces.getWorkspaceUsage, {
    workspaceDbId: auth.workspaceDbId,
  });
  return (
    usage.activeArtifacts + usage.activeImages >=
    SANDBOX_ACTIVE_PUBLISHABLE_LIMIT
  );
}

// ---------------------------------------------------------------------------
// get_page
// ---------------------------------------------------------------------------

const getPage: McpToolDefinition = {
  name: "get_page",
  description:
    "Fetch a page's HTML, title, and metadata by its pageId. Only pages in the " +
    "connected workspace are accessible.",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    properties: {
      pageId: {
        type: "string",
        description: "The page's public id (returned from publish_page).",
        minLength: 1,
        maxLength: 128,
      },
    },
    required: ["pageId"],
  },
  annotations: {
    title: "Get a page",
    readOnlyHint: true,
    destructiveHint: false,
  },
  handler: async (ctx, auth, args) => {
    const input = requireObject(args);
    const pageId = requireString(input.pageId, "pageId", 128);

    const artifact = await ctx.runQuery(internal.artifacts.getByArtifactId, {
      artifactId: pageId,
    });
    if (!artifact || artifact.deletedAt !== undefined) {
      return toolError(`Page not found: ${pageId}`);
    }
    if (artifact.workspaceId !== auth.workspaceDbId) {
      return toolError(`Page not found: ${pageId}`);
    }

    const blob = await ctx.storage.get(artifact.storageId);
    if (!blob) {
      return toolError(
        `Page storage is missing for ${pageId} — please re-publish the page.`,
      );
    }
    const html = await blob.text();
    const preview = html.length > 500 ? html.slice(0, 500) + "…" : html;
    const url = artifactUrl(getSiteUrl(), artifact.artifactId, artifact.title);

    return {
      content: [
        {
          type: "text",
          text:
            `Page ${artifact.artifactId}` +
            (artifact.title ? ` — "${artifact.title}"` : "") +
            `\nURL: ${url}\n` +
            `Created: ${new Date(artifact.createdAt).toISOString()}\n` +
            `Views: ${artifact.viewCount}\n\n` +
            `--- Preview (first 500 chars) ---\n${preview}`,
        },
      ],
      structuredContent: {
        pageId: artifact.artifactId,
        url,
        title: artifact.title ?? null,
        html,
        createdAt: new Date(artifact.createdAt).toISOString(),
        updatedAt: new Date(artifact.updatedAt).toISOString(),
        expiresAt: artifact.expiresAt
          ? new Date(artifact.expiresAt).toISOString()
          : null,
        viewCount: artifact.viewCount,
        byteSize: artifact.byteSize ?? null,
      },
    };
  },
};

// ---------------------------------------------------------------------------
// update_page
// ---------------------------------------------------------------------------

const updatePage: McpToolDefinition = {
  name: "update_page",
  description:
    "Replace an existing page's HTML (and optionally its title). The URL stays " +
    "the same. Only pages in the connected workspace can be updated.",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    properties: {
      pageId: {
        type: "string",
        description: "The page's public id (returned from publish_page).",
        minLength: 1,
        maxLength: 128,
      },
      html: {
        type: "string",
        description: "Replacement HTML document (max 5 MB).",
        maxLength: MAX_PAYLOAD_SIZE,
      },
      title: {
        type: "string",
        description: "Optional new title.",
        maxLength: 200,
      },
    },
    required: ["pageId", "html"],
  },
  annotations: {
    title: "Update a page",
    destructiveHint: false,
    idempotentHint: true,
  },
  handler: async (ctx, auth, args) => {
    const input = requireObject(args);
    const pageId = requireString(input.pageId, "pageId", 128);
    const html = requireString(input.html, "html", MAX_PAYLOAD_SIZE);
    const title = optionalString(input.title, "title", 200);

    if (html.length === 0) {
      return toolError("`html` is empty — nothing to update.");
    }

    const bodyBytes = new TextEncoder().encode(html);
    const blob = new Blob([bodyBytes], { type: "text/html" });
    const newStorageId = await ctx.storage.store(blob);

    try {
      await ctx.runMutation(internal.artifacts.updateArtifactInWorkspace, {
        artifactId: pageId,
        workspaceId: auth.workspaceDbId,
        newStorageId,
        title,
        byteSize: bodyBytes.byteLength,
      });
    } catch (err) {
      await ctx.storage.delete(newStorageId);
      const code = convexErrorCode(err);
      if (code === "NOT_FOUND" || code === "FORBIDDEN") {
        return toolError(`Page not found: ${pageId}`);
      }
      throw err;
    }

    const url = artifactUrl(getSiteUrl(), pageId, title);
    return {
      content: [
        {
          type: "text",
          text: `Updated. URL: ${url}`,
        },
      ],
      structuredContent: {
        pageId,
        url,
        updatedAt: new Date().toISOString(),
      },
    };
  },
};

// ---------------------------------------------------------------------------
// delete_page
// ---------------------------------------------------------------------------

const deletePage: McpToolDefinition = {
  name: "delete_page",
  description:
    "Soft-delete a page by its pageId. The public URL will return 404 after " +
    "deletion. Only pages in the connected workspace can be deleted.",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    properties: {
      pageId: {
        type: "string",
        description: "The page's public id (returned from publish_page).",
        minLength: 1,
        maxLength: 128,
      },
    },
    required: ["pageId"],
  },
  annotations: {
    title: "Delete a page",
    destructiveHint: true,
    idempotentHint: true,
  },
  handler: async (ctx, auth, args) => {
    const input = requireObject(args);
    const pageId = requireString(input.pageId, "pageId", 128);

    try {
      await ctx.runMutation(
        internal.artifacts.softDeleteArtifactInWorkspace,
        {
          artifactId: pageId,
          workspaceId: auth.workspaceDbId,
        },
      );
    } catch (err) {
      const code = convexErrorCode(err);
      if (code === "NOT_FOUND" || code === "FORBIDDEN") {
        return toolError(`Page not found: ${pageId}`);
      }
      throw err;
    }

    return {
      content: [
        {
          type: "text",
          text: `Deleted page ${pageId}.`,
        },
      ],
      structuredContent: {
        pageId,
        deleted: true,
      },
    };
  },
};

// ---------------------------------------------------------------------------
// list_pages
// ---------------------------------------------------------------------------

const listPages: McpToolDefinition = {
  name: "list_pages",
  description:
    "List active (non-deleted, non-expired) pages in the connected workspace. " +
    "Returns most recently created first.",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    properties: {
      limit: {
        type: "integer",
        description: "Max pages to return (default 20, max 100).",
        minimum: 1,
        maximum: 100,
      },
    },
  },
  annotations: {
    title: "List pages",
    readOnlyHint: true,
    destructiveHint: false,
  },
  handler: async (ctx, auth, args) => {
    const input =
      args === undefined || args === null ? {} : requireObject(args);
    let limit = 20;
    if (input.limit !== undefined) {
      if (typeof input.limit !== "number" || !Number.isInteger(input.limit)) {
        throw new ConvexError({
          code: "INVALID_ARGUMENT",
          message: "`limit` must be an integer",
        });
      }
      limit = Math.min(100, Math.max(1, input.limit));
    }

    const rows = await ctx.runQuery(
      internal.artifacts.listWorkspaceArtifacts,
      { workspaceId: auth.workspaceDbId },
    );
    const sorted = [...rows].sort((a, b) => b.createdAt - a.createdAt);
    const limited = sorted.slice(0, limit);
    const siteUrl = getSiteUrl();

    const pages = limited.map((r) => ({
      pageId: r.artifactId,
      url: artifactUrl(siteUrl, r.artifactId, r.title),
      title: r.title ?? null,
      createdAt: new Date(r.createdAt).toISOString(),
      updatedAt: new Date(r.updatedAt).toISOString(),
      expiresAt: r.expiresAt ? new Date(r.expiresAt).toISOString() : null,
      byteSize: r.byteSize ?? null,
      viewCount: r.viewCount,
    }));

    const summary = pages.length === 0
      ? "No active pages in this workspace yet."
      : pages
          .map(
            (p, i) =>
              `${i + 1}. ${p.pageId}${p.title ? ` — ${p.title}` : ""} (${p.url})`,
          )
          .join("\n");

    return {
      content: [
        {
          type: "text",
          text: `Found ${pages.length} page${pages.length === 1 ? "" : "s"}.${
            pages.length > 0 ? "\n\n" + summary : ""
          }`,
        },
      ],
      structuredContent: {
        pages,
        total: pages.length,
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

export const TOOLS: McpToolDefinition[] = [
  publishPage,
  getPage,
  updatePage,
  deletePage,
  listPages,
];

export function getTool(name: string): McpToolDefinition | undefined {
  return TOOLS.find((t) => t.name === name);
}

export function listTools(): Array<Omit<McpToolDefinition, "handler">> {
  return TOOLS.map((t) => ({
    name: t.name,
    description: t.description,
    inputSchema: t.inputSchema,
    annotations: t.annotations,
  }));
}
