import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { generateApiKey, hashApiKey, constantTimeEqual } from "./auth";

const MAGIC_LINK_EXPIRY_MS = 15 * 60 * 1000; // 15 minutes

/**
 * Generate a random session token (64-char hex string).
 */
function generateSessionToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Generate a random token for magic link.
 * Returns a 64-char hex string.
 */
function generateMagicToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Hash a magic link token using SHA-256.
 */
async function hashToken(token: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(token);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Request a magic link for email authentication.
 * Creates or gets the user, generates a token, stores its hash and expiry.
 * In dev mode, logs the magic link URL to Convex function logs.
 */
export const requestMagicLink = mutation({
  args: {
    email: v.string(),
  },
  handler: async (ctx, args) => {
    const email = args.email.toLowerCase().trim();

    // Create or get existing user
    const existing = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();

    let userId;
    if (existing) {
      userId = existing._id;
    } else {
      const now = Date.now();
      userId = await ctx.db.insert("users", {
        email,
        plan: "free",
        createdAt: now,
        updatedAt: now,
      });
    }

    // Generate magic link token
    const token = generateMagicToken();
    const tokenHash = await hashToken(token);
    const expiresAt = Date.now() + MAGIC_LINK_EXPIRY_MS;

    // Store token hash and expiry on user
    await ctx.db.patch(userId, {
      magicLinkTokenHash: tokenHash,
      magicLinkExpiresAt: expiresAt,
      updatedAt: Date.now(),
    });

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3001";
    const verificationUrl = `${baseUrl}/auth/verify?token=${token}&email=${encodeURIComponent(email)}`;
    console.log(`[Magic Link] Verification URL: ${verificationUrl}`);

    // Send magic link email via Resend
    await ctx.scheduler.runAfter(0, internal.email.sendMagicLinkEmail, {
      to: email,
      verificationUrl,
    });

    // When DEV_MAGIC_LINK_TOKEN env var is set, return the token in the response
    // for dev/test automation
    const devMagicLinkToken = process.env.DEV_MAGIC_LINK_TOKEN;
    if (devMagicLinkToken) {
      return { success: true, token, verificationUrl };
    }

    return { success: true };
  },
});

/**
 * Verify a magic link token. On success:
 * - Sets emailVerifiedAt
 * - Generates and stores API key hash
 * - Clears magic link token
 * - Emits signup_verified and api_key_issued events
 * - Returns the plaintext API key (shown once to user)
 */
export const verifyMagicLink = mutation({
  args: {
    email: v.string(),
    token: v.string(),
  },
  handler: async (ctx, args) => {
    const email = args.email.toLowerCase().trim();

    const user = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();

    if (!user) {
      return { success: false, error: "Invalid or expired link" };
    }

    // Check if token hash exists
    if (!user.magicLinkTokenHash || !user.magicLinkExpiresAt) {
      return { success: false, error: "Invalid or expired link" };
    }

    // Check expiry
    if (Date.now() > user.magicLinkExpiresAt) {
      // Clear expired token
      await ctx.db.patch(user._id, {
        magicLinkTokenHash: undefined,
        magicLinkExpiresAt: undefined,
        updatedAt: Date.now(),
      });
      return { success: false, error: "Magic link has expired" };
    }

    // Hash the provided token and compare using constant-time comparison
    const providedHash = await hashToken(args.token);
    if (!constantTimeEqual(providedHash, user.magicLinkTokenHash)) {
      return { success: false, error: "Invalid or expired link" };
    }

    const sessionToken = generateSessionToken();
    const now = Date.now();
    const isFirstVerification = !user.emailVerifiedAt;
    const alreadyHasApiKey = !!user.apiKeyHash;

    // Only generate a new API key if the user doesn't already have one
    let apiKey: string | undefined;
    if (!alreadyHasApiKey) {
      apiKey = generateApiKey();
      const apiKeyHash = await hashApiKey(apiKey);
      await ctx.db.patch(user._id, {
        emailVerifiedAt: user.emailVerifiedAt ?? now,
        apiKeyHash,
        sessionToken,
        magicLinkTokenHash: undefined,
        magicLinkExpiresAt: undefined,
        updatedAt: now,
      });
    } else {
      await ctx.db.patch(user._id, {
        emailVerifiedAt: user.emailVerifiedAt ?? now,
        sessionToken,
        magicLinkTokenHash: undefined,
        magicLinkExpiresAt: undefined,
        updatedAt: now,
      });
    }

    // Emit signup_verified event (only on first verification)
    if (isFirstVerification) {
      await ctx.runMutation(internal.events.trackEvent, {
        type: "signup_verified",
        userId: user._id,
        timestamp: now,
      });
    }

    // Emit api_key_issued event (only when a new key is generated)
    if (apiKey) {
      await ctx.runMutation(internal.events.trackEvent, {
        type: "api_key_issued",
        userId: user._id,
        timestamp: now,
      });
    }

    return { success: true, apiKey, sessionToken };
  },
});

/**
 * Regenerate API key for a verified user.
 * Generates a new key, updates the hash, invalidates the old key.
 * Emits api_key_issued event.
 */
export const regenerateApiKey = mutation({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_sessionToken", (q) => q.eq("sessionToken", args.sessionToken))
      .unique();

    if (!user) {
      return { success: false, error: "Invalid session" };
    }

    // Must be verified to regenerate
    if (!user.emailVerifiedAt) {
      return { success: false, error: "Email not verified" };
    }

    // Generate new API key
    const apiKey = generateApiKey();
    const apiKeyHash = await hashApiKey(apiKey);
    const now = Date.now();

    await ctx.db.patch(user._id, {
      apiKeyHash,
      updatedAt: now,
    });

    // Emit api_key_issued event
    await ctx.runMutation(internal.events.trackEvent, {
      type: "api_key_issued",
      userId: user._id,
      timestamp: now,
    });

    return { success: true, apiKey };
  },
});

/**
 * Get the current user status (for displaying auth state in the UI).
 * Does NOT return the API key (it's only shown once at verification time).
 */
export const getUserStatus = query({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_sessionToken", (q) => q.eq("sessionToken", args.sessionToken))
      .unique();

    if (!user) {
      return null;
    }

    return {
      email: user.email,
      isVerified: !!user.emailVerifiedAt,
      hasApiKey: !!user.apiKeyHash,
      plan: user.plan,
    };
  },
});
