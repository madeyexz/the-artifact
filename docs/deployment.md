# Deployment Guide

This project has two deployable surfaces:

- the Next.js app, which serves the marketing site, auth pages, dashboard, docs,
  and hosted app SSR routes;
- the Convex deployment, which serves the REST API, public asset URLs, storage,
  auth callbacks, scheduled work, and HTTP actions.

Deploy them together whenever a change touches both `app/` and `convex/`.
If you only need the REST publishing API and public artifact URLs, deploy the
Convex surface; Vercel is only required for the Next.js UI, dashboard, auth
flows, MCP consent, and `/app/:id` SSR renderer.

## Environment Model

Use at least two environments:

| Environment | Frontend | Convex | Stripe | Purpose |
|---|---|---|---|---|
| Local | `http://localhost:3001` | dev deployment | optional test mode | development |
| Preview | preview URL | preview/dev deployment | optional test mode | PR validation |
| Production | production domain | prod deployment | optional live mode | real users |

Keep production secrets out of local files. Set server-side secrets on Convex
with `bunx convex env set`, and set frontend public variables in your hosting
provider.

## Required Public Frontend Variables

Set these wherever the Next.js app runs:

```bash
NEXT_PUBLIC_CONVEX_URL=https://<deployment>.convex.cloud
NEXT_PUBLIC_CONVEX_SITE_URL=https://<deployment>.convex.site
NEXT_PUBLIC_APP_URL=https://<your-app-domain>
```

Vercel previews fall back to the generated `VERCEL_URL`. Set
`NEXT_PUBLIC_APP_URL` explicitly for production and for other hosting providers.

For local development, copy `.env.example` to `.env.local` and point it at your
development Convex deployment.

## Required Convex Variables

Set these on the Convex deployment that will serve API traffic:

```bash
bunx convex env set CONVEX_SITE_URL https://<deployment>.convex.site
bunx convex env set SITE_URL https://<your-app-domain>
```

## Optional Convex Variables

Account sign-in. Configure either complete provider pair or leave all four
variables unset for a no-login deployment:

```bash
bunx convex env set AUTH_GITHUB_ID <github-oauth-client-id>
bunx convex env set AUTH_GITHUB_SECRET <github-oauth-client-secret>
bunx convex env set AUTH_GOOGLE_ID <google-oauth-client-id>
bunx convex env set AUTH_GOOGLE_SECRET <google-oauth-client-secret>
```

Anonymous key creation is enabled by default. Operators can disable permanent
no-login key issuance while keeping existing keys active:

```bash
bunx convex env set ANONYMOUS_KEY_CREATION_ENABLED false
```

Paid-plan billing:

```bash
bunx convex env set STRIPE_SECRET_KEY <stripe-secret-key>
bunx convex env set STRIPE_WEBHOOK_SECRET <stripe-webhook-secret>
bunx convex env set STRIPE_PRO_PRICE_ID <stripe-recurring-price-id>
```

Analytics and admin tooling:

```bash
bunx convex env set POSTHOG_API_KEY <posthog-api-key>
bunx convex env set RESEND_API_KEY <resend-api-key>
bunx convex env set RESEND_FROM_EMAIL "The Artifact <noreply@example.com>"
bunx convex env set ADMIN_SECRET <admin-secret>
```

For production, pass `--prod` when setting or deploying production Convex
configuration.

## Deploy Convex

Deploy Convex functions after changing anything under `convex/`:

```bash
bunx convex deploy
```

Use the production flag or project-specific Convex workflow your team has
configured for production releases.

## Deploy Next.js

Build and deploy the frontend through your hosting provider. For Vercel, connect
the GitHub repository and configure the public environment variables above.

Before promoting a release:

```bash
bun test:once
bun run typecheck
bun run lint
bun run build
bun audit --audit-level=high
```

## Stripe Webhooks

Skip this section for free-only self-hosted instances.

Point Stripe webhooks at the Convex site URL:

```text
https://<deployment>.convex.site/stripe/webhook
```

Subscribe to:

- `customer.subscription.created`
- `customer.subscription.updated`
- `customer.subscription.deleted`

Use test-mode Stripe keys outside production, and live-mode Stripe keys only for
the production deployment.

## OAuth Redirect URLs

Configure OAuth providers with these callback URLs:

```text
https://<deployment>.convex.site/api/auth/callback/github
https://<deployment>.convex.site/api/auth/callback/google
```

Make sure `SITE_URL` points at the matching frontend origin so sign-in returns
users to the correct app.
