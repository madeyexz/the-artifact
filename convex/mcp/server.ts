import type { Context } from "hono";
import type { ActionCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import {
  type JsonRpcRequest,
  type JsonRpcResponse,
  JSONRPC_ERRORS,
  errorResponse,
  isValidRequest,
  successResponse,
} from "./jsonRpc";
import {
  MCP_PROTOCOL_HEADER,
  MCP_PROTOCOL_VERSION,
  MCP_SESSION_HEADER,
  generateSessionId,
} from "./session";
import {
  authenticateMcpToken,
  buildWwwAuthenticateHeader,
  type McpAuthContext,
} from "./auth";
import { getTool, listTools } from "./tools";
import {
  MCP_GUIDE,
  MCP_GUIDE_DESCRIPTION,
  MCP_GUIDE_MIME,
  MCP_GUIDE_NAME,
  MCP_GUIDE_URI,
  MCP_INSTRUCTIONS,
} from "./guide";

/**
 * MCP Streamable HTTP transport for The Artifact (v0).
 *
 * Endpoint: POST /mcp (JSON-RPC), GET /mcp (SSE — not supported in v0),
 * OPTIONS /mcp (CORS). All requests authenticated via Bearer token from
 * the OAuth adapter in convex/mcp/oauth.ts.
 *
 * v0 is stateless: sessions are generated on initialize but not persisted.
 * See convex/mcp/session.ts for the rationale.
 */

type McpContext = Context<{
  Bindings: {
    [Name in keyof ActionCtx]: ActionCtx[Name];
  };
}>;

export const MCP_SERVER_INFO = {
  name: "the-artifact",
  title: "The Artifact — publish HTML artifacts",
  version: "0.1.0",
} as const;

/** Backwards-compat alias — see convex/mcp/guide.ts for the source. */
export const MCP_SERVER_INSTRUCTIONS = MCP_INSTRUCTIONS;

function resourceMetadataUrl(): string {
  const base = process.env.CONVEX_SITE_URL || "";
  return `${base}/.well-known/oauth-protected-resource`;
}

function applyCorsHeaders(c: McpContext): void {
  c.res.headers.set("Access-Control-Allow-Origin", "*");
  c.res.headers.set(
    "Access-Control-Allow-Methods",
    "POST, GET, OPTIONS, DELETE",
  );
  c.res.headers.set(
    "Access-Control-Allow-Headers",
    [
      "Authorization",
      "Content-Type",
      MCP_SESSION_HEADER,
      MCP_PROTOCOL_HEADER,
      "Last-Event-ID",
    ].join(", "),
  );
  c.res.headers.set(
    "Access-Control-Expose-Headers",
    [MCP_SESSION_HEADER, MCP_PROTOCOL_HEADER, "WWW-Authenticate"].join(", "),
  );
}

function unauthorizedResponse(
  c: McpContext,
  description: string,
): Response {
  return new Response(
    JSON.stringify({ error: "unauthorized", error_description: description }),
    {
      status: 401,
      headers: {
        "Content-Type": "application/json",
        "WWW-Authenticate": buildWwwAuthenticateHeader(
          resourceMetadataUrl(),
          description,
        ),
      },
    },
  );
}

/**
 * Top-level dispatch for MCP JSON-RPC requests. Returns a JsonRpcResponse,
 * or null for notifications (which get no reply per JSON-RPC spec).
 */
async function dispatch(
  ctx: ActionCtx,
  auth: McpAuthContext,
  req: JsonRpcRequest,
): Promise<JsonRpcResponse | null> {
  const id = req.id ?? null;
  const isNotification = req.id === undefined;

  try {
    switch (req.method) {
      case "initialize":
        return successResponse(id, {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: {
            tools: { listChanged: false },
            resources: { listChanged: false, subscribe: false },
          },
          serverInfo: MCP_SERVER_INFO,
          instructions: MCP_INSTRUCTIONS,
        });

      case "ping":
        return successResponse(id, {});

      case "tools/list":
        return successResponse(id, { tools: listTools() });

      case "resources/list":
        return successResponse(id, {
          resources: [
            {
              uri: MCP_GUIDE_URI,
              name: MCP_GUIDE_NAME,
              description: MCP_GUIDE_DESCRIPTION,
              mimeType: MCP_GUIDE_MIME,
            },
          ],
        });

      case "resources/read": {
        const params = (req.params ?? {}) as Record<string, unknown>;
        if (params.uri !== MCP_GUIDE_URI) {
          return errorResponse(
            id,
            JSONRPC_ERRORS.INVALID_PARAMS,
            `Unknown resource URI: ${String(params.uri)}`,
          );
        }
        return successResponse(id, {
          contents: [
            {
              uri: MCP_GUIDE_URI,
              mimeType: MCP_GUIDE_MIME,
              text: MCP_GUIDE,
            },
          ],
        });
      }

      case "tools/call": {
        const params = (req.params ?? {}) as Record<string, unknown>;
        const name = params.name;
        if (typeof name !== "string") {
          return errorResponse(
            id,
            JSONRPC_ERRORS.INVALID_PARAMS,
            "`name` is required and must be a string",
          );
        }
        const tool = getTool(name);
        if (!tool) {
          return errorResponse(
            id,
            JSONRPC_ERRORS.METHOD_NOT_FOUND,
            `Unknown tool: ${name}`,
          );
        }
        const result = await tool.handler(ctx, auth, params.arguments);
        await ctx.runMutation(internal.mcp.analytics.recordToolInvocation, {
          tokenDbId: auth.tokenDbId,
          tool: name,
          isError: result.isError === true,
        });
        return successResponse(id, result);
      }

      case "notifications/initialized":
      case "notifications/cancelled":
      case "notifications/progress":
        // Notifications — no response.
        return null;

      default:
        if (isNotification) return null;
        return errorResponse(
          id,
          JSONRPC_ERRORS.METHOD_NOT_FOUND,
          `Unknown method: ${req.method}`,
        );
    }
  } catch (err) {
    if (isNotification) return null;
    const message = err instanceof Error ? err.message : "Internal error";
    return errorResponse(id, JSONRPC_ERRORS.INTERNAL_ERROR, message);
  }
}

async function handleMcpPost(c: McpContext): Promise<Response> {
  applyCorsHeaders(c);

  const authResult = await authenticateMcpToken(
    c.env,
    c.req.header("Authorization"),
  );
  if (!authResult.ok) {
    const description =
      authResult.failure.reason === "missing"
        ? "No Authorization header"
        : authResult.failure.reason === "malformed"
          ? "Malformed Authorization header"
          : authResult.failure.reason === "expired"
            ? "Token has expired"
            : authResult.failure.reason === "revoked"
              ? "Token has been revoked"
              : "Invalid token";
    const response = unauthorizedResponse(c, description);
    applyCorsHeaders({
      ...c,
      res: response,
    } as McpContext);
    return response;
  }
  const { auth } = authResult;

  // Audience binding (RFC 8707): the token was minted for a specific
  // resource; reject if the bearer is replaying it against a different
  // audience. In v0 there is only one audience but this closes the hole
  // preemptively.
  const expectedAudience = `${process.env.CONVEX_SITE_URL || ""}/mcp`;
  if (auth.audience !== expectedAudience) {
    return unauthorizedResponse(c, "Token audience mismatch");
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(
      errorResponse(null, JSONRPC_ERRORS.PARSE_ERROR, "Invalid JSON body"),
      200,
    );
  }

  // We accept a single request or a batch (array). Per MCP 2025-11-25,
  // responses to a batch are returned as a JSON array in the same order;
  // notifications in the batch are omitted from the response.
  const sessionId =
    c.req.header(MCP_SESSION_HEADER) ?? generateSessionId();
  c.res.headers.set(MCP_SESSION_HEADER, sessionId);
  c.res.headers.set(MCP_PROTOCOL_HEADER, MCP_PROTOCOL_VERSION);

  if (Array.isArray(body)) {
    const responses: JsonRpcResponse[] = [];
    for (const item of body) {
      if (!isValidRequest(item)) {
        responses.push(
          errorResponse(
            null,
            JSONRPC_ERRORS.INVALID_REQUEST,
            "Not a valid JSON-RPC 2.0 request",
          ),
        );
        continue;
      }
      const result = await dispatch(c.env, auth, item);
      if (result !== null) responses.push(result);
    }
    if (responses.length === 0) {
      // Batch of only notifications — spec says return 202 Accepted.
      return new Response(null, { status: 202, headers: c.res.headers });
    }
    return c.json(responses, 200);
  }

  if (!isValidRequest(body)) {
    return c.json(
      errorResponse(
        null,
        JSONRPC_ERRORS.INVALID_REQUEST,
        "Not a valid JSON-RPC 2.0 request",
      ),
      200,
    );
  }

  const result = await dispatch(c.env, auth, body);
  if (result === null) {
    // Single notification — 202 Accepted.
    return new Response(null, { status: 202, headers: c.res.headers });
  }
  return c.json(result, 200);
}

export async function handleMcpGet(c: McpContext): Promise<Response> {
  applyCorsHeaders(c);
  // v0 does not initiate server-side notifications, so we have nothing to
  // stream. Per spec, servers that don't support SSE SHOULD return 405.
  return new Response(
    JSON.stringify({
      error: "method_not_allowed",
      error_description:
        "Server-initiated SSE stream is not supported in this MCP version.",
    }),
    {
      status: 405,
      headers: {
        "Content-Type": "application/json",
        Allow: "POST, OPTIONS",
      },
    },
  );
}

export function handleMcpOptions(c: McpContext): Response {
  applyCorsHeaders(c);
  return new Response(null, { status: 204, headers: c.res.headers });
}

export { handleMcpPost };
