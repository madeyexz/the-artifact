"use node";

import { StripeSubscriptions } from "@convex-dev/stripe";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import { internalAction } from "./_generated/server";

const stripeComponent = (components as Record<string, any>).stripe;
const stripe = new StripeSubscriptions(stripeComponent, {});
const DEFAULT_STRIPE_PRO_PRICE_ID = "price_1TDI263A8s7EBRSgWQqlLyLQ";

function getAppUrl() {
  return process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3001";
}

function getProPriceId() {
  return process.env.STRIPE_PRO_PRICE_ID || DEFAULT_STRIPE_PRO_PRICE_ID;
}

export const createCheckoutUrl = internalAction({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args): Promise<string> => {
    const user = await ctx.runQuery(internal.users.getUserById, {
      userId: args.userId,
    });

    if (!user) {
      throw new Error("User not found");
    }

    if (user.plan === "pro") {
      throw new Error("User is already on Pro plan");
    }

    const { customerId } = await stripe.getOrCreateCustomer(ctx, {
      userId: String(user._id),
      email: user.email,
      name: user.email,
    });

    const session = await stripe.createCheckoutSession(ctx, {
      priceId: getProPriceId(),
      customerId,
      mode: "subscription",
      successUrl: `${getAppUrl()}/dashboard?upgraded=true`,
      cancelUrl: `${getAppUrl()}/dashboard?billingCanceled=true`,
      metadata: {
        userId: String(user._id),
        userEmail: user.email,
      },
      subscriptionMetadata: {
        userId: String(user._id),
        userEmail: user.email,
      },
    });

    if (!session.url) {
      throw new Error("Stripe checkout session did not return a URL");
    }

    return session.url;
  },
});

export const createBillingPortalSessionUrl = internalAction({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args): Promise<string> => {
    const user = await ctx.runQuery(internal.users.getUserById, {
      userId: args.userId,
    });

    if (!user) {
      throw new Error("User not found");
    }

    if (user.plan !== "pro") {
      throw new Error("Only Pro users can manage billing");
    }

    const { customerId } = await stripe.getOrCreateCustomer(ctx, {
      userId: String(user._id),
      email: user.email,
      name: user.email,
    });

    const session = await stripe.createCustomerPortalSession(ctx, {
      customerId,
      returnUrl: `${getAppUrl()}/dashboard`,
    });

    return session.url;
  },
});
