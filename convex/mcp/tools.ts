import { ConvexError } from "convex/values";
import type { ActionCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import {
  FREE_TIER_TTL_MS,
  MAX_PAYLOAD_SIZE,
  generateArtifactId,
} from "../artifacts";
import { artifactUrl } from "../_lib/urlUtils";
import { getUpgradeUrl } from "../_lib/billingMessages";
import { renderSpec } from "../_lib/jsonRender";
import type { McpAuthContext } from "./auth";
import { SANDBOX_ACTIVE_PUBLISHABLE_LIMIT } from "../workspaces";
import { MCP_GUIDE } from "./guide";

/**
 * MCP tool definitions for The Artifact (v0). See docs/MCP.md §6.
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

function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function shortDate(iso: string): string {
  return iso.replace("T", " ").replace(/:\d{2}\.\d{3}Z$/, "Z");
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
    "Publish a new static HTML page to a public URL on The Artifact. Returns " +
    "{pageId, url, expiresAt}. Use this when you already have well-formed " +
    "HTML; for structured-output tree specs, use publish_json_page instead. " +
    "Pages are served under a sandbox CSP: inline scripts/styles work, " +
    "external scripts/stylesheets are BLOCKED — inline everything. Free-tier " +
    "pages expire after 24h (max 3 active), Pro pages are permanent. To " +
    "edit a page after publishing, call update_page with the returned " +
    "pageId — do not re-publish (URL stability matters). Errors surface as " +
    "isError:true (empty html, 5MB max, free-tier quota). Call get_guide() " +
    "for the full HTML authoring reference.",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    properties: {
      html: {
        type: "string",
        description:
          "Full HTML document to publish (max 5 MB). Start with <!doctype html>. " +
          "CSP rules: inline <script> and <style> work; external <script src=...> " +
          "and <link rel='stylesheet'> are BLOCKED; images/fonts/media/fetch() to " +
          "any origin work; javascript: URLs are inert. See get_guide() for details.",
        maxLength: MAX_PAYLOAD_SIZE,
      },
      title: {
        type: "string",
        description:
          "Optional human-readable title. Shown in the dashboard and slugified into the URL path.",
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
        "Sandbox limit reached. Claim this workspace at The Artifact to keep publishing.",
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
          `Free-tier limit reached (3 active pages). Upgrade to Pro at ${getUpgradeUrl()} or delete an existing page first.`,
        );
      }
      throw err;
    }

    const url = artifactUrl(getSiteUrl(), artifactId, title);
    const expiresLine = expiresAt
      ? `Expires: ${new Date(expiresAt).toISOString()} (free tier — call update_page before expiry if you need it to persist; upgrade to Pro for permanent hosting).`
      : "Never expires (Pro plan).";

    return {
      content: [
        {
          type: "text",
          text:
            `Published.\n` +
            `pageId: ${artifactId}\n` +
            `url:    ${url}\n` +
            expiresLine +
            `\nTo edit this page later without changing the URL, call ` +
            `update_page with pageId="${artifactId}".`,
        },
      ],
      structuredContent: {
        pageId: artifactId,
        url,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
        plan: auth.plan,
        byteSize: bodyBytes.byteLength,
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
    "Fetch a page's HTML, title, and metadata by pageId. Use this to inspect " +
    "what's currently published before an update, or to show the user what's " +
    "at a given URL. Only pages in the token's workspace are visible — pages " +
    "in other workspaces, deleted pages, and free-tier pages past their 24h " +
    "expiry surface as isError:\"Page not found\" (identical messages avoid " +
    "leaking existence).",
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
    "Replace an existing page's HTML (and optionally its title). The public " +
    "URL and pageId stay the same across updates — any link already shared " +
    "with the user keeps working. Prefer this over re-publishing for any " +
    "iteration on the same content. Same CSP/inline rules as publish_page. " +
    "This tool accepts raw HTML only; if the page was published via " +
    "publish_json_page and you want to keep editing as a spec, either render " +
    "your new spec to HTML locally and pass that here, or call " +
    "update_json_page with the replacement spec. Errors as isError:\"Page " +
    "not found\" when the page is deleted, expired, or in another workspace; " +
    "\"html is empty\" for empty input; JSON-RPC INVALID_PARAMS for oversize " +
    "html (>5MB).",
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
          text:
            `Updated.\n` +
            `pageId: ${pageId}\n` +
            `url:    ${url}\n` +
            `The URL is unchanged — any link you already shared still works.`,
        },
      ],
      structuredContent: {
        pageId,
        url,
        updatedAt: new Date().toISOString(),
        byteSize: bodyBytes.byteLength,
      },
    };
  },
};

// ---------------------------------------------------------------------------
// update_json_page
// ---------------------------------------------------------------------------

const updateJsonPage: McpToolDefinition = {
  name: "update_json_page",
  description:
    "Replace an existing page's content from a JSON render spec, preserving " +
    "the public URL and pageId. Spec-native counterpart to update_page — " +
    "applies the same validation publish_json_page does (event handlers and " +
    "dangerous URLs cause the call to fail). Use this to iterate on pages " +
    "originally published via publish_json_page without leaving the safety-" +
    "by-construction path. Errors as isError on invalid spec shape, " +
    "rejected attributes, quota issues, or a missing / cross-workspace page.",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    properties: {
      pageId: {
        type: "string",
        description: "The page's public id (returned from publish_page or publish_json_page).",
        minLength: 1,
        maxLength: 128,
      },
      spec: {
        type: "object",
        description:
          "Replacement JSON render spec — same shape as publish_json_page.spec. " +
          "See get_guide() for the full grammar.",
        properties: {
          root: { type: "string" },
          elements: { type: "object" },
          meta: { type: "object" },
        },
        required: ["root", "elements"],
      },
      title: {
        type: "string",
        description: "Optional new title.",
        maxLength: 200,
      },
    },
    required: ["pageId", "spec"],
  },
  annotations: {
    title: "Update a page (JSON spec)",
    destructiveHint: false,
    idempotentHint: true,
  },
  handler: async (ctx, auth, args) => {
    const input = requireObject(args);
    const pageId = requireString(input.pageId, "pageId", 128);
    const title = optionalString(input.title, "title", 200);

    if (typeof input.spec !== "object" || input.spec === null) {
      return toolError("`spec` must be an object matching the render spec shape.");
    }

    let html: string;
    try {
      html = renderSpec(input.spec);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Spec validation failed";
      return toolError(`Invalid JSON render spec: ${message}`);
    }
    if (html.length > MAX_PAYLOAD_SIZE) {
      return toolError(
        `Rendered HTML exceeds the 5 MB limit (${formatByteSize(html.length)}). Simplify the spec.`,
      );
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
          text:
            `Updated from JSON spec.\n` +
            `pageId: ${pageId}\n` +
            `url:    ${url}\n` +
            `The URL is unchanged — any link you already shared still works.`,
        },
      ],
      structuredContent: {
        pageId,
        url,
        updatedAt: new Date().toISOString(),
        byteSize: bodyBytes.byteLength,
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
    "Soft-delete a page by pageId. The public URL starts returning 404. " +
    "Marked destructive so MCP clients prompt the user for confirmation " +
    "before calling. Idempotent: deleting an already-deleted or never-existed " +
    "pageId returns isError:\"Page not found\" rather than a protocol error. " +
    "Only operates on pages in the token's workspace. Use for genuine " +
    "cleanup — don't delete-then-re-publish as an iteration pattern " +
    "(use update_page instead to keep URL stability).",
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
    "List active (non-deleted, non-expired) pages in the token's workspace. " +
    "Sorted newest first. Returns pageId, url, title, createdAt, updatedAt, " +
    "expiresAt, byteSize, and viewCount per page — use these to help the " +
    "user decide which pages to update vs delete. Default limit 20, max 100. " +
    "The text response is a numbered summary; richer per-page data is in " +
    "structuredContent.pages.",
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
          .map((p, i) => {
            const bytes =
              p.byteSize != null ? ` · ${formatByteSize(p.byteSize)}` : "";
            const exp = p.expiresAt
              ? ` · expires ${shortDate(p.expiresAt)}`
              : " · permanent";
            return (
              `${i + 1}. ${p.pageId}` +
              (p.title ? ` — ${p.title}` : "") +
              `\n   ${p.url}\n` +
              `   created ${shortDate(p.createdAt)}${bytes}${exp} · ${p.viewCount} view${p.viewCount === 1 ? "" : "s"}`
            );
          })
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
// publish_json_page
// ---------------------------------------------------------------------------

const publishJsonPage: McpToolDefinition = {
  name: "publish_json_page",
  description:
    "Publish a page from a structured JSON render spec instead of raw HTML. " +
    "Preferable for structured-output models — HTML generation happens on " +
    "the server so you can't produce broken tags or unescaped content. The " +
    "server also strips event handlers (onclick, etc.) and dangerous URLs " +
    "(javascript:, non-image data:). Spec shape: " +
    "{ root: string, elements: {[id]: { type, props?, children?, text? } }, " +
    "meta?: { title?, style?, viewport?, charset? } }. Max 500 elements, max " +
    "50 levels of nesting. See get_guide() / artifact://guide for the full " +
    "spec grammar and worked examples. Returns {pageId, url, expiresAt} " +
    "like publish_page.",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    properties: {
      spec: {
        type: "object",
        description:
          "Flat-tree JSON render spec. `root` is the id of the top-level element; " +
          "`elements` maps each id to an element ({type, props?, children?, text?}). " +
          "`meta.style` is raw CSS text emitted verbatim into a <style> block in the " +
          "document head — use it for :hover, @media, @keyframes, CSS custom " +
          "properties, and anything else per-element `props.style` cannot express. " +
          "See get_guide() for the full grammar + worked examples.",
        properties: {
          root: {
            type: "string",
            description: "The id of the root element (must be a key in `elements`).",
          },
          elements: {
            type: "object",
            description:
              "Map of element id → element object. Each element has {type, props?, children?, text?}. " +
              "Event handlers (onclick, onload, etc.) are REJECTED; javascript:/non-image data: URLs are REJECTED. " +
              "Max 500 elements total, max 50 levels of nesting.",
          },
          meta: {
            type: "object",
            description:
              "Optional document-level metadata.",
            properties: {
              title: { type: "string" },
              style: {
                type: "string",
                description:
                  "Raw CSS text emitted verbatim into a <style> block in the document head. " +
                  "Use this for @media, :hover, @keyframes, CSS custom properties — anything per-element style objects can't express. " +
                  "Target elements via class selectors (set them via props.class on each element).",
              },
              viewport: { type: "string" },
              charset: { type: "string" },
            },
          },
        },
        required: ["root", "elements"],
      },
      title: {
        type: "string",
        description:
          "Optional human-readable title. Shown in the dashboard and slugified into the URL path.",
        maxLength: 200,
      },
    },
    required: ["spec"],
  },
  annotations: {
    title: "Publish a page (JSON spec)",
    destructiveHint: false,
    idempotentHint: false,
  },
  handler: async (ctx, auth, args) => {
    const input = requireObject(args);
    if (typeof input.spec !== "object" || input.spec === null) {
      return toolError("`spec` must be an object matching the render spec shape.");
    }
    const title = optionalString(input.title, "title", 200);

    let html: string;
    try {
      html = renderSpec(input.spec);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Spec validation failed";
      return toolError(`Invalid JSON render spec: ${message}`);
    }

    if (html.length > MAX_PAYLOAD_SIZE) {
      return toolError(
        `Rendered HTML exceeds the 5 MB limit (${formatByteSize(html.length)}). Simplify the spec.`,
      );
    }

    if (
      auth.workspaceStatus === "unclaimed" &&
      (await isSandboxLimitReached(ctx, auth))
    ) {
      return toolError(
        "Sandbox limit reached. Claim this workspace at The Artifact to keep publishing.",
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
      await ctx.storage.delete(storageId);
      if (convexErrorCode(err) === "QUOTA_EXCEEDED") {
        return toolError(
          `Free-tier limit reached (3 active pages). Upgrade to Pro at ${getUpgradeUrl()} or delete an existing page first.`,
        );
      }
      throw err;
    }

    const url = artifactUrl(getSiteUrl(), artifactId, title);
    const expiresLine = expiresAt
      ? `Expires: ${new Date(expiresAt).toISOString()} (free tier).`
      : "Never expires (Pro plan).";

    return {
      content: [
        {
          type: "text",
          text:
            `Published from JSON spec.\n` +
            `pageId: ${artifactId}\n` +
            `url:    ${url}\n` +
            expiresLine +
            `\nTo edit this page later without changing the URL, call ` +
            `update_page with pageId="${artifactId}" (render your updated ` +
            `spec to HTML locally and pass the HTML), or update_json_page ` +
            `with the replacement spec if you prefer the spec-native path.`,
        },
      ],
      structuredContent: {
        pageId: artifactId,
        url,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
        plan: auth.plan,
        byteSize: bodyBytes.byteLength,
      },
    };
  },
};

// ---------------------------------------------------------------------------
// get_guide
// ---------------------------------------------------------------------------

const getGuide: McpToolDefinition = {
  name: "get_guide",
  description:
    "Return the full agent guide for The Artifact (positioning, plans, HTML " +
    "authoring rules, lifecycle patterns, error semantics, worked examples). " +
    "Use this when the MCP client didn't surface the server `instructions` " +
    "field or the `artifact://guide` resource — or when you want a refresher " +
    "deeper than the condensed instructions block. No arguments.",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    properties: {},
  },
  annotations: {
    title: "Get The Artifact agent guide",
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
  },
  handler: async () => {
    return {
      content: [{ type: "text", text: MCP_GUIDE }],
      structuredContent: {
        guide: MCP_GUIDE,
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

export const TOOLS: McpToolDefinition[] = [
  publishPage,
  publishJsonPage,
  getPage,
  updatePage,
  updateJsonPage,
  deletePage,
  listPages,
  getGuide,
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
