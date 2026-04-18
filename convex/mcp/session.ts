/**
 * MCP session id management.
 *
 * v0 is stateless: we generate a session id on initialize and return it in
 * the Mcp-Session-Id header, but we do not persist session state anywhere.
 * Subsequent requests can present any session id and we accept it, relying
 * on the bearer token for auth. This is spec-allowed for stateless servers.
 *
 * If v1 needs per-session state (e.g. to coordinate resumable SSE streams),
 * extend this module rather than scattering session logic across handlers.
 */

export const MCP_SESSION_HEADER = "Mcp-Session-Id";
export const MCP_PROTOCOL_HEADER = "MCP-Protocol-Version";
export const MCP_PROTOCOL_VERSION = "2025-11-25";

/**
 * Generate a session id. Uses crypto.randomUUID() (available in the Convex
 * edge runtime) — 36 chars, hex+dashes, collision-resistant.
 */
export function generateSessionId(): string {
  return crypto.randomUUID();
}

/**
 * Shape check — we accept any non-empty printable-ASCII string so that
 * clients can use their own session id scheme.
 */
export function isValidSessionId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 256 &&
    /^[\x21-\x7e]+$/.test(value)
  );
}
