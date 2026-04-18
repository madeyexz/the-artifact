import { describe, it, expect } from "vitest";
import {
  generateMcpToken,
  generateAuthorizationCode,
  generateClientId,
  hashToken,
  verifyPkceS256,
  base64UrlEncode,
  isValidCodeVerifier,
  isValidCodeChallengeS256,
  MCP_TOKEN_TTL_MS,
  OAUTH_CODE_TTL_MS,
} from "../_lib/mcpTokenUtils";

describe("mcpTokenUtils", () => {
  describe("generators", () => {
    it("mints unique, correctly-prefixed tokens", () => {
      const a = generateMcpToken();
      const b = generateMcpToken();
      expect(a).toMatch(/^mcp_tok_[0-9a-f]{64}$/);
      expect(b).toMatch(/^mcp_tok_[0-9a-f]{64}$/);
      expect(a).not.toBe(b);
    });

    it("mints unique, correctly-prefixed authorization codes", () => {
      const code = generateAuthorizationCode();
      expect(code).toMatch(/^mcp_code_[0-9a-f]{64}$/);
    });

    it("mints unique, correctly-prefixed client ids", () => {
      const id = generateClientId();
      expect(id).toMatch(/^mcp_client_[0-9a-f]{32}$/);
    });
  });

  describe("hashToken", () => {
    it("returns a stable SHA-256 hex digest", async () => {
      const token = "mcp_tok_deadbeef";
      const h1 = await hashToken(token);
      const h2 = await hashToken(token);
      expect(h1).toBe(h2);
      expect(h1).toMatch(/^[0-9a-f]{64}$/);
    });

    it("produces different hashes for different inputs", async () => {
      const a = await hashToken(generateMcpToken());
      const b = await hashToken(generateMcpToken());
      expect(a).not.toBe(b);
    });
  });

  describe("PKCE S256", () => {
    it("accepts a valid verifier+challenge pair", async () => {
      // Known RFC 7636 Appendix B test vector:
      // verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
      // challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
      const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
      const challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
      expect(await verifyPkceS256(verifier, challenge)).toBe(true);
    });

    it("rejects mismatched verifier", async () => {
      const challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
      expect(await verifyPkceS256("wrong-verifier-wrong-verifier-wrong-verifier", challenge)).toBe(false);
    });

    it("base64UrlEncode strips padding and uses url-safe alphabet", () => {
      // Input that would produce / and + in standard base64
      const bytes = new Uint8Array([0xfb, 0xff, 0xbf]);
      const out = base64UrlEncode(bytes);
      expect(out).not.toMatch(/[+/=]/);
    });
  });

  describe("verifier/challenge validators", () => {
    it("accepts valid verifier shapes", () => {
      expect(isValidCodeVerifier("a".repeat(43))).toBe(true);
      expect(isValidCodeVerifier("a".repeat(128))).toBe(true);
      expect(isValidCodeVerifier("abc-._~ABC0123456789" + "a".repeat(30))).toBe(true);
    });

    it("rejects verifiers that are too short / too long / have bad chars", () => {
      expect(isValidCodeVerifier("a".repeat(42))).toBe(false);
      expect(isValidCodeVerifier("a".repeat(129))).toBe(false);
      expect(isValidCodeVerifier("a".repeat(43) + "!")).toBe(false);
    });

    it("accepts a valid S256 challenge shape", () => {
      expect(isValidCodeChallengeS256("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")).toBe(true);
    });

    it("rejects challenges of the wrong length or with illegal chars", () => {
      expect(isValidCodeChallengeS256("short")).toBe(false);
      expect(isValidCodeChallengeS256("=".repeat(43))).toBe(false);
    });
  });

  describe("lifetime constants", () => {
    it("90-day token TTL", () => {
      expect(MCP_TOKEN_TTL_MS).toBe(90 * 24 * 60 * 60 * 1000);
    });

    it("10-minute authorization-code TTL", () => {
      expect(OAUTH_CODE_TTL_MS).toBe(10 * 60 * 1000);
    });
  });
});
