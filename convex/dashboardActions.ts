"use node";

import { v } from "convex/values";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";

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

    const checkoutUrl: string = await ctx.runAction(
      internal.billingActions.createCheckoutUrl,
      {
        userId: user._id,
      },
    );

    return checkoutUrl;
  },
});

export const createBillingPortalSession = action({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx, args): Promise<string> => {
    const user = await ctx.runQuery(internal.dashboard.getUserBySession, {
      sessionToken: args.sessionToken,
    });

    if (!user) {
      throw new Error("Unauthorized");
    }

    if (user.plan !== "pro") {
      throw new Error("Only Pro users can manage billing");
    }

    const portalUrl: string = await ctx.runAction(
      internal.billingActions.createBillingPortalSessionUrl,
      {
        userId: user._id,
      },
    );

    return portalUrl;
  },
});
