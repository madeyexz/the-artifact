export const BILLING_NOT_CONFIGURED_MESSAGE =
  "Billing is not configured. Set STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, and STRIPE_PRO_PRICE_ID to enable paid upgrades.";

export const BILLING_PORTAL_NOT_CONFIGURED_MESSAGE =
  "Billing portal is not configured. Set STRIPE_SECRET_KEY to enable billing management.";

export function isStripeBillingConfigured() {
  return Boolean(
    process.env.STRIPE_SECRET_KEY &&
      process.env.STRIPE_WEBHOOK_SECRET &&
      process.env.STRIPE_PRO_PRICE_ID,
  );
}

export function assertStripeBillingConfigured() {
  if (!isStripeBillingConfigured()) {
    throw new Error(BILLING_NOT_CONFIGURED_MESSAGE);
  }
}

export function assertStripeBillingPortalConfigured() {
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error(BILLING_PORTAL_NOT_CONFIGURED_MESSAGE);
  }
}

export function getStripeProPriceId() {
  const priceId = process.env.STRIPE_PRO_PRICE_ID;
  if (!priceId) {
    throw new Error(BILLING_NOT_CONFIGURED_MESSAGE);
  }
  return priceId;
}
