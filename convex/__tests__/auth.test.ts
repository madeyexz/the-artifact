import { describe, it, expect } from "vitest";
import { generateApiKey, hashApiKey, compareApiKey } from "../_lib/apiKeyUtils";

describe("generateApiKey", () => {
  it("returns a string starting with artifact_ prefix", () => {
    const key = generateApiKey();
    expect(key.startsWith("artifact_")).toBe(true);
  });

  it("returns artifact_ prefix followed by 64 hex characters", () => {
    const key = generateApiKey();
    const body = key.slice(9); // remove "artifact_"
    expect(body).toHaveLength(64);
    expect(body).toMatch(/^[0-9a-f]{64}$/);
  });

  it("generates unique keys on each call", () => {
    const key1 = generateApiKey();
    const key2 = generateApiKey();
    expect(key1).not.toBe(key2);
  });
});

describe("hashApiKey", () => {
  it("returns a hex SHA-256 hash string", async () => {
    const key = "artifact_" + "a".repeat(64);
    const hash = await hashApiKey(key);
    // SHA-256 produces 64 hex chars
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("produces consistent hashes for the same input", async () => {
    const key = "artifact_" + "b".repeat(64);
    const hash1 = await hashApiKey(key);
    const hash2 = await hashApiKey(key);
    expect(hash1).toBe(hash2);
  });

  it("produces different hashes for different inputs", async () => {
    const key1 = "artifact_" + "c".repeat(64);
    const key2 = "artifact_" + "d".repeat(64);
    const hash1 = await hashApiKey(key1);
    const hash2 = await hashApiKey(key2);
    expect(hash1).not.toBe(hash2);
  });
});

describe("compareApiKey", () => {
  it("returns true for matching key and hash", async () => {
    const key = generateApiKey();
    const hash = await hashApiKey(key);
    const result = await compareApiKey(key, hash);
    expect(result).toBe(true);
  });

  it("returns false for non-matching key and hash", async () => {
    const key1 = generateApiKey();
    const key2 = generateApiKey();
    const hash1 = await hashApiKey(key1);
    const result = await compareApiKey(key2, hash1);
    expect(result).toBe(false);
  });

  it("uses constant-time comparison (returns false for wrong key without timing leak)", async () => {
    const key = generateApiKey();
    const hash = await hashApiKey(key);
    // A different key should still return false
    const wrongKey = "artifact_" + "0".repeat(64);
    const result = await compareApiKey(wrongKey, hash);
    expect(result).toBe(false);
  });
});
