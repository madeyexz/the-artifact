import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import {
  defineRateLimits,
  type RateLimitConfig,
} from "convex-helpers/server/rateLimit";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * 60 * 60 * 1000;

/**
 * Rate limit configurations.
 *
 * - apiKeyFree: Per-API-key limit for free tier users (60 req/min)
 * - apiKeyPro: Per-API-key limit for pro tier users (120 req/min)
 * - ipServing: Per-IP limit on artifact serving endpoint (120 req/min)
 */

export const FREE_RATE_LIMIT: RateLimitConfig = {
  kind: "token bucket",
  rate: 60,
  period: MINUTE,
  capacity: 60,
};

export const SANDBOX_RATE_LIMIT: RateLimitConfig = {
  kind: "token bucket",
  rate: 30,
  period: MINUTE,
  capacity: 30,
};

export const PRO_RATE_LIMIT: RateLimitConfig = {
  kind: "token bucket",
  rate: 120,
  period: MINUTE,
  capacity: 120,
};

export const IP_SERVING_RATE_LIMIT: RateLimitConfig = {
  kind: "token bucket",
  rate: 120,
  period: MINUTE,
  capacity: 120,
};

export const WORKSPACE_CREATE_IP_RATE_LIMIT: RateLimitConfig = {
  kind: "fixed window",
  rate: 20,
  period: DAY,
};

export const OAUTH_REGISTER_IP_RATE_LIMIT: RateLimitConfig = {
  kind: "fixed window",
  rate: 10,
  period: HOUR,
};

export const OAUTH_TOKEN_IP_RATE_LIMIT: RateLimitConfig = {
  kind: "token bucket",
  rate: 30,
  period: MINUTE,
  capacity: 30,
};

export const { rateLimit, checkRateLimit, resetRateLimit } = defineRateLimits({
  apiKeySandbox: SANDBOX_RATE_LIMIT,
  apiKeyFree: FREE_RATE_LIMIT,
  apiKeyPro: PRO_RATE_LIMIT,
  ipServing: IP_SERVING_RATE_LIMIT,
  workspaceCreateIp: WORKSPACE_CREATE_IP_RATE_LIMIT,
  oauthRegisterIp: OAUTH_REGISTER_IP_RATE_LIMIT,
  oauthTokenIp: OAUTH_TOKEN_IP_RATE_LIMIT,
});

/**
 * Consume a rate limit token for an API key.
 * Called from HTTP actions before processing the request.
 *
 * Returns { ok: true } if allowed, or { ok: false, retryAfter: number }
 * where retryAfter is the epoch ms when a retry could succeed.
 */
export const consumeApiKeyRateLimit = internalMutation({
  args: {
    apiKeyHash: v.string(),
    plan: v.string(),
  },
  handler: async (ctx, args) => {
    const name =
      args.plan === "pro"
        ? "apiKeyPro"
        : args.plan === "sandbox"
          ? "apiKeySandbox"
          : "apiKeyFree";
    const result = await rateLimit(ctx, {
      name,
      key: args.apiKeyHash,
    });

    if (!result.ok) {
      return {
        ok: false as const,
        retryAfter: result.retryAt ?? Date.now() + 1000,
      };
    }

    return { ok: true as const, retryAfter: undefined };
  },
});

/**
 * Consume a rate limit token for an IP address on the serving endpoint.
 * Called from HTTP actions before serving artifacts.
 *
 * Returns { ok: true } if allowed, or { ok: false, retryAfter: number }
 * where retryAfter is the epoch ms when a retry could succeed.
 */
export const consumeIpRateLimit = internalMutation({
  args: {
    ip: v.string(),
  },
  handler: async (ctx, args) => {
    const result = await rateLimit(ctx, {
      name: "ipServing",
      key: args.ip,
    });

    if (!result.ok) {
      return {
        ok: false as const,
        retryAfter: result.retryAt ?? Date.now() + 1000,
      };
    }

    return { ok: true as const, retryAfter: undefined };
  },
});

export const consumeWorkspaceCreateIpRateLimit = internalMutation({
  args: {
    ip: v.string(),
  },
  handler: async (ctx, args) => {
    const result = await rateLimit(ctx, {
      name: "workspaceCreateIp",
      key: args.ip,
    });

    if (!result.ok) {
      return {
        ok: false as const,
        retryAfter: result.retryAt ?? Date.now() + 1000,
      };
    }

    return { ok: true as const, retryAfter: undefined };
  },
});

function oauthIpRateLimit(name: "oauthRegisterIp" | "oauthTokenIp") {
  return internalMutation({
    args: { ip: v.string() },
    handler: async (ctx, args) => {
      const result = await rateLimit(ctx, { name, key: args.ip });
      if (!result.ok) {
        return {
          ok: false as const,
          retryAfter: result.retryAt ?? Date.now() + 1000,
        };
      }
      return { ok: true as const, retryAfter: undefined };
    },
  });
}

export const consumeOauthRegisterIpRateLimit = oauthIpRateLimit(
  "oauthRegisterIp",
);

export const consumeOauthTokenIpRateLimit = oauthIpRateLimit("oauthTokenIp");
