"use node";

import { StripeSubscriptions } from "@convex-dev/stripe";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import { internalAction, type ActionCtx } from "./_generated/server";
import { mapStripeSubscriptionToPlan } from "./billing";
import {
  assertStripeBillingConfigured,
  assertStripeBillingPortalConfigured,
  getStripeProPriceId,
} from "./_lib/billingConfig";
import { getConfiguredFrontendUrl } from "./_lib/billingMessages";

const stripeComponent = (components as Record<string, any>).stripe;
const stripe = new StripeSubscriptions(stripeComponent, {});

function getAppUrl() {
  return getConfiguredFrontendUrl("http://localhost:3001");
}

function getBillingEmail(user: {
  email?: string;
}) {
  return user.email;
}

function getBillingName(user: {
  _id: string;
  email?: string;
  name?: string;
  tokenIdentifier?: string;
}) {
  return user.name ?? user.email ?? user.tokenIdentifier ?? String(user._id);
}

async function resolveBillingPortalCustomerId(
  ctx: ActionCtx,
  user: { _id: string; email?: string; name?: string; tokenIdentifier?: string },
) {
  const subscriptions: Array<{
    stripeCustomerId: string;
    status: string;
    currentPeriodEnd: number;
  }> = await ctx.runQuery(stripeComponent.public.listSubscriptionsByUserId, {
    userId: String(user._id),
  });

  const activeSubscription = subscriptions
    .filter((subscription) => mapStripeSubscriptionToPlan(subscription.status) === "pro")
    .sort((left, right) => right.currentPeriodEnd - left.currentPeriodEnd)[0];

  if (activeSubscription) {
    await ctx.runMutation(stripeComponent.public.createOrUpdateCustomer, {
      stripeCustomerId: activeSubscription.stripeCustomerId,
      email: getBillingEmail(user),
      name: getBillingName(user),
      metadata: { userId: String(user._id) },
    });

    return activeSubscription.stripeCustomerId;
  }

  const { customerId } = await stripe.getOrCreateCustomer(ctx, {
    userId: String(user._id),
    email: getBillingEmail(user),
    name: getBillingName(user),
  });

  return customerId;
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

    assertStripeBillingConfigured();

    const { customerId } = await stripe.getOrCreateCustomer(ctx, {
      userId: String(user._id),
      email: getBillingEmail(user),
      name: getBillingName(user),
    });

    const session = await stripe.createCheckoutSession(ctx, {
      priceId: getStripeProPriceId(),
      customerId,
      mode: "subscription",
      successUrl: `${getAppUrl()}/dashboard?upgraded=true`,
      cancelUrl: `${getAppUrl()}/dashboard?billingCanceled=true`,
      metadata: {
        userId: String(user._id),
        ...(user.email ? { userEmail: user.email } : {}),
      },
      subscriptionMetadata: {
        userId: String(user._id),
        ...(user.email ? { userEmail: user.email } : {}),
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

    assertStripeBillingPortalConfigured();

    const customerId = await resolveBillingPortalCustomerId(ctx, user);

    const session = await stripe.createCustomerPortalSession(ctx, {
      customerId,
      returnUrl: `${getAppUrl()}/dashboard`,
    });

    return session.url;
  },
});
