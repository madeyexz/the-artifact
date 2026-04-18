/**
 * Minimal JSON-RPC 2.0 types + helpers for the MCP server.
 *
 * Spec: https://www.jsonrpc.org/specification
 * MCP wraps JSON-RPC 2.0 — every MCP message is a JSON-RPC request,
 * response, or notification.
 */

export type JsonRpcId = string | number | null;

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: JsonRpcId;
  method: string;
  params?: unknown;
}

export interface JsonRpcSuccessResponse {
  jsonrpc: "2.0";
  id: JsonRpcId;
  result: unknown;
}

export interface JsonRpcErrorResponse {
  jsonrpc: "2.0";
  id: JsonRpcId;
  error: {
    code: number;
    message: string;
    data?: unknown;
  };
}

export type JsonRpcResponse = JsonRpcSuccessResponse | JsonRpcErrorResponse;

/** Standard JSON-RPC 2.0 error codes. */
export const JSONRPC_ERRORS = {
  PARSE_ERROR: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL_ERROR: -32603,
} as const;

export function successResponse(
  id: JsonRpcId,
  result: unknown,
): JsonRpcSuccessResponse {
  return { jsonrpc: "2.0", id, result };
}

export function errorResponse(
  id: JsonRpcId,
  code: number,
  message: string,
  data?: unknown,
): JsonRpcErrorResponse {
  const err: JsonRpcErrorResponse["error"] = { code, message };
  if (data !== undefined) {
    err.data = data;
  }
  return { jsonrpc: "2.0", id, error: err };
}

/**
 * A JSON-RPC notification is a request with no id. Notifications get no
 * response from the server (per spec). Used for MCP's `notifications/*`
 * messages (e.g. `notifications/initialized`).
 */
export function isNotification(
  req: JsonRpcRequest,
): req is JsonRpcRequest & { id?: undefined } {
  return req.id === undefined;
}

/** Lightweight validation — confirms the shape is JSON-RPC 2.0. */
export function isValidRequest(value: unknown): value is JsonRpcRequest {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  if (v.jsonrpc !== "2.0") return false;
  if (typeof v.method !== "string") return false;
  if (
    v.id !== undefined &&
    typeof v.id !== "string" &&
    typeof v.id !== "number" &&
    v.id !== null
  ) {
    return false;
  }
  return true;
}
