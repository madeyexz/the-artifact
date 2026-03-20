"use node";

import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import {
  lemonSqueezySetup,
  createCheckout,
} from "@lemonsqueezy/lemonsqueezy.js";

/**
 * Create a LemonSqueezy checkout URL for upgrading to Pro.
 * Rejects if user is already on the Pro plan.
 * Uses the LemonSqueezy SDK to generate a unique checkout URL.
 *
 * This action runs in Node.js runtime because the LemonSqueezy SDK
 * requires Node.js built-in modules.
 */
export const createCheckoutUrl = internalAction({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args): Promise<string> => {
    // Look up user
    const user = await ctx.runQuery(internal.users.getUserById, {
      userId: args.userId,
    });

    if (!user) {
      throw new Error("User not found");
    }

    if (user.plan === "pro") {
      throw new Error("User is already on Pro plan");
    }

    // Initialize LemonSqueezy SDK
    const apiKey = process.env.LEMONSQUEEZY_API_KEY;
    if (!apiKey) {
      throw new Error("LEMONSQUEEZY_API_KEY not configured");
    }

    lemonSqueezySetup({ apiKey });

    const storeId = process.env.LEMONSQUEEZY_STORE_ID;
    const variantId = process.env.LEMONSQUEEZY_PRO_VARIANT_ID;

    if (!storeId || !variantId) {
      throw new Error(
        "LEMONSQUEEZY_STORE_ID and LEMONSQUEEZY_PRO_VARIANT_ID must be configured",
      );
    }

    const { data, error } = await createCheckout(storeId, variantId, {
      checkoutData: {
        email: user.email,
        custom: {
          user_id: args.userId,
        },
      },
      checkoutOptions: {
        embed: false,
        media: true,
        logo: true,
        discount: true,
      },
      productOptions: {
        redirectUrl: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3001"}/dashboard?upgraded=true`,
        receiptButtonText: "Go to Dashboard",
        receiptLinkUrl: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3001"}/dashboard`,
      },
    });

    if (error) {
      throw new Error(`Checkout creation failed: ${error.message}`);
    }

    return data!.data.attributes.url;
  },
});
