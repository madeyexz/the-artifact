/**
 * API key utilities: generation, SHA-256 hashing, and constant-time comparison.
 *
 * Keys use the format: artifact_ + 32 random bytes hex-encoded (64 hex chars).
 * Keys are never stored in plaintext — only SHA-256 hashes are persisted.
 */

const API_KEY_PREFIX = "artifact_";
const RANDOM_BYTES_LENGTH = 32;

/**
 * Generate a new API key with the artifact_ prefix followed by 64 hex characters.
 * Uses crypto.getRandomValues for cryptographically secure randomness.
 */
export function generateApiKey(): string {
  const bytes = new Uint8Array(RANDOM_BYTES_LENGTH);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return API_KEY_PREFIX + hex;
}

/**
 * Hash an API key using SHA-256 via the Web Crypto API.
 * Returns a lowercase hex string of the hash.
 */
export async function hashApiKey(key: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(key);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hashString(value: string): Promise<string> {
  return await hashApiKey(value);
}

/**
 * Constant-time string comparison to prevent timing attacks.
 * Compares all characters regardless of mismatch position.
 * If lengths differ, pads the shorter string and always returns false.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let result = a.length ^ b.length;
  for (let i = 0; i < len; i++) {
    result |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return result === 0;
}

/**
 * Compare an API key against a stored hash using constant-time comparison.
 * Hashes the provided key and compares byte-by-byte to avoid timing attacks.
 */
export async function compareApiKey(
  key: string,
  storedHash: string,
): Promise<boolean> {
  const keyHash = await hashApiKey(key);
  return constantTimeEqual(keyHash, storedHash);
}
