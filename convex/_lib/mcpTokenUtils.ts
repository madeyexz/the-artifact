import { hashString, constantTimeEqual } from "./apiKeyUtils";

/**
 * Token, code, and client-id utilities for the MCP OAuth adapter.
 *
 * Formats:
 *   access token:        mcp_tok_   + 64 hex chars  (32 random bytes)
 *   authorization code:  mcp_code_  + 64 hex chars  (32 random bytes)
 *   client id:           mcp_client_ + 32 hex chars (16 random bytes)
 *
 * Tokens and codes are never stored in plaintext; only SHA-256 hashes.
 * Client ids are non-secret identifiers and stored verbatim.
 */

const TOKEN_PREFIX = "mcp_tok_";
const CODE_PREFIX = "mcp_code_";
const CLIENT_ID_PREFIX = "mcp_client_";
const TOKEN_RANDOM_BYTES = 32;
const CODE_RANDOM_BYTES = 32;
const CLIENT_ID_RANDOM_BYTES = 16;

/** Token lifetime: 90 days, per docs/MCP.md §10 decision #5. */
export const MCP_TOKEN_TTL_MS = 90 * 24 * 60 * 60 * 1000;

/** Authorization-code lifetime: 10 minutes (per OAuth 2.1 guidance). */
export const OAUTH_CODE_TTL_MS = 10 * 60 * 1000;

/** Default scope v0 tokens are minted with. */
export const DEFAULT_SCOPE = "artifacts:rw";

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function generateMcpToken(): string {
  return TOKEN_PREFIX + randomHex(TOKEN_RANDOM_BYTES);
}

export function generateAuthorizationCode(): string {
  return CODE_PREFIX + randomHex(CODE_RANDOM_BYTES);
}

export function generateClientId(): string {
  return CLIENT_ID_PREFIX + randomHex(CLIENT_ID_RANDOM_BYTES);
}

/** Hash a bearer token or authorization code for storage. */
export async function hashToken(value: string): Promise<string> {
  return hashString(value);
}

/**
 * Verify a PKCE code_verifier against a stored code_challenge using the S256
 * method. S256 is the only method we support (plain is banned in OAuth 2.1).
 *
 * Spec: RFC 7636 §4.2 — challenge = BASE64URL(SHA256(verifier)).
 */
export async function verifyPkceS256(
  verifier: string,
  expectedChallenge: string,
): Promise<boolean> {
  const encoder = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(verifier),
  );
  const computedChallenge = base64UrlEncode(new Uint8Array(hashBuffer));
  return constantTimeEqual(computedChallenge, expectedChallenge);
}

/** RFC 7515 base64url (no padding, url-safe alphabet). */
export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/**
 * Validate that a PKCE code_verifier matches the RFC 7636 §4.1 charset and
 * length constraints: 43–128 chars, [A-Za-z0-9-._~].
 */
export function isValidCodeVerifier(value: string): boolean {
  return value.length >= 43 && value.length <= 128 && /^[A-Za-z0-9\-._~]+$/.test(value);
}

/**
 * Validate that a PKCE code_challenge matches the RFC 7636 §4.2 shape for
 * the S256 method: base64url-encoded SHA-256 output (43 chars, url-safe).
 */
export function isValidCodeChallengeS256(value: string): boolean {
  return value.length === 43 && /^[A-Za-z0-9\-_]+$/.test(value);
}
