/**
 * API key utilities: generation, SHA-256 hashing, and constant-time comparison.
 *
 * Keys use the format: msa_ + 32 random bytes hex-encoded (64 hex chars).
 * Keys are never stored in plaintext — only SHA-256 hashes are persisted.
 */

const API_KEY_PREFIX = "msa_";
const RANDOM_BYTES_LENGTH = 32;

/**
 * Generate a new API key with the msa_ prefix followed by 64 hex characters.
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

/**
 * Compare an API key against a stored hash using constant-time comparison.
 * Hashes the provided key and compares byte-by-byte to avoid timing attacks.
 */
export async function compareApiKey(
  key: string,
  storedHash: string,
): Promise<boolean> {
  const keyHash = await hashApiKey(key);

  // Constant-time comparison: always compare all bytes regardless of mismatch
  if (keyHash.length !== storedHash.length) {
    return false;
  }

  let result = 0;
  for (let i = 0; i < keyHash.length; i++) {
    result |= keyHash.charCodeAt(i) ^ storedHash.charCodeAt(i);
  }
  return result === 0;
}
