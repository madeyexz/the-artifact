"use node";

import { v } from "convex/values";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";

/**
 * Create a LemonSqueezy checkout URL for the authenticated dashboard user.
 * Validates session token, checks that user is free tier, then generates
 * a checkout URL via the LemonSqueezy SDK.
 */
export const createCheckout = action({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx, args): Promise<string> => {
    // Validate session and get user
    const user = await ctx.runQuery(internal.dashboard.getUserBySession, {
      sessionToken: args.sessionToken,
    });

    if (!user) {
      throw new Error("Unauthorized");
    }

    if (user.plan === "pro") {
      throw new Error("Already on Pro plan");
    }

    // Delegate to the internal checkout action
    const checkoutUrl: string = await ctx.runAction(
      internal.billingActions.createCheckoutUrl,
      {
        userId: user._id,
      },
    );

    return checkoutUrl;
  },
});
