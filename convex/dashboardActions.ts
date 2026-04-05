"use node";

import { getAuthUserId } from "@convex-dev/auth/server";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import { buildUserActorId } from "./_lib/analytics";

function getIdentityEmail(identity: {
  email?: string | null;
  name?: string | null;
  subject: string;
  tokenIdentifier: string;
}) {
  return (
    identity.email ??
    identity.name ??
    identity.subject ??
    identity.tokenIdentifier
  );
}

export const createCheckout = action({
  args: {},
  handler: async (ctx): Promise<string> => {
    const identity = await ctx.auth.getUserIdentity();
    const userId = await getAuthUserId(ctx);
    if (!identity || !userId) {
      throw new Error("Unauthorized");
    }

    const user = await ctx.runMutation(internal.users.ensureUserById, {
      userId,
      tokenIdentifier: identity.tokenIdentifier,
      email: identity.email ?? undefined,
      name: identity.name ?? undefined,
      image: identity.pictureUrl ?? undefined,
    });

    if (!user) {
      throw new Error("Unable to create account");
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

    await ctx.runMutation(internal.events.trackEvent, {
      type: "checkout_started",
      userId: user._id,
      actorId: buildUserActorId(user._id),
      metadata: {
        source_surface: "dashboard",
        actor_type: "signed_in_user",
        plan: user.plan,
      },
      timestamp: Date.now(),
    });

    return checkoutUrl;
  },
});

export const createBillingPortalSession = action({
  args: {},
  handler: async (ctx): Promise<string> => {
    const identity = await ctx.auth.getUserIdentity();
    const userId = await getAuthUserId(ctx);
    if (!identity || !userId) {
      throw new Error("Unauthorized");
    }

    const user = await ctx.runMutation(internal.users.ensureUserById, {
      userId,
      tokenIdentifier: identity.tokenIdentifier,
      email: identity.email ?? undefined,
      name: identity.name ?? undefined,
      image: identity.pictureUrl ?? undefined,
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

    await ctx.runMutation(internal.events.trackEvent, {
      type: "billing_portal_opened",
      userId: user._id,
      actorId: buildUserActorId(user._id),
      metadata: {
        source_surface: "dashboard",
        actor_type: "signed_in_user",
        plan: user.plan,
      },
      timestamp: Date.now(),
    });

    return portalUrl;
  },
});
