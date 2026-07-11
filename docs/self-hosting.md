# Self-Hosting Guide

This guide walks through running your own `the-artifact` deployment.

## Prerequisites

- Bun
- A Convex account and project
- OAuth credentials for GitHub and/or Google, only if you want account sign-in
- A Stripe account if you want paid plans
- A PostHog project if you want product analytics
- A frontend host such as Vercel, only if you want the Next.js web app

## Deployment Modes

For the smallest agent-native setup, Convex alone is enough. The Convex site URL
serves the REST API, public artifact URLs, image URLs, CSV files, datasets, and
no-login API key generation.

Add a Next.js frontend host such as Vercel when you want the landing page, docs,
dashboard, claim/sign-in flows, MCP OAuth consent, or `/app/:id` SSR app routes.

## 1. Install Dependencies

```bash
bun install
```

## 2. Configure Local Environment

Copy the example environment file:

```bash
cp .env.example .env.local
```

Then fill in:

```bash
NEXT_PUBLIC_CONVEX_URL=https://<deployment>.convex.cloud
NEXT_PUBLIC_CONVEX_SITE_URL=https://<deployment>.convex.site
NEXT_PUBLIC_APP_URL=http://localhost:3001
```

`bunx convex dev` will populate `CONVEX_DEPLOYMENT` when you select or create a
Convex deployment.

## 3. Configure Convex

Start Convex once to create or select a deployment:

```bash
bunx convex dev
```

Set the server-side environment variables on Convex:

```bash
bunx convex env set CONVEX_SITE_URL https://<deployment>.convex.site
bunx convex env set SITE_URL http://localhost:3001
bunx convex env set ANONYMOUS_KEY_CREATION_ENABLED true
```

Optional OAuth sign-in:

```bash
bunx convex env set AUTH_GITHUB_ID <github-oauth-client-id>
bunx convex env set AUTH_GITHUB_SECRET <github-oauth-client-secret>
bunx convex env set AUTH_GOOGLE_ID <google-oauth-client-id>
bunx convex env set AUTH_GOOGLE_SECRET <google-oauth-client-secret>
```

Optional paid-plan billing:

```bash
bunx convex env set STRIPE_SECRET_KEY <stripe-secret-key>
bunx convex env set STRIPE_WEBHOOK_SECRET <stripe-webhook-secret>
bunx convex env set STRIPE_PRO_PRICE_ID <stripe-recurring-price-id>
```

Optional analytics and admin tooling:

```bash
bunx convex env set POSTHOG_API_KEY <posthog-api-key>
bunx convex env set RESEND_API_KEY <resend-api-key>
bunx convex env set RESEND_FROM_EMAIL "The Artifact <noreply@example.com>"
bunx convex env set ADMIN_SECRET <admin-secret>
```

For a free-only instance, leave the Stripe variables unset. If you enable paid
plans locally, use test/sandbox Stripe values.

`POST /v1/keys` is enabled by default. Set
`ANONYMOUS_KEY_CREATION_ENABLED=false` if your deployment should accept only
keys created through an account-backed flow. Existing keys continue to work.

## 4. Optional: Configure OAuth Providers

Create OAuth apps in GitHub and Google only if you want sign-in, claimed
workspaces, or account-backed dashboard management. Add Convex Auth callbacks:

```text
https://<deployment>.convex.site/api/auth/callback/github
https://<deployment>.convex.site/api/auth/callback/google
```

Set the app/homepage URL to your local or deployed frontend origin.

## 5. Run Locally

Keep Convex running:

```bash
bunx convex dev
```

In another terminal:

```bash
bun dev
```

Open `http://localhost:3001`.

## 6. Validate the Deployment

```bash
bun test:once
bun run typecheck
bun run lint
bun run build
bun audit --audit-level=high
```

Open the app and click **Generate API key**, or create one from the API:

```bash
curl -X POST https://<deployment>.convex.site/v1/keys \
  -H "Content-Type: application/json" \
  -d '{"name":"Personal workspace"}'
```

Then publish a test artifact:

```bash
curl -X POST https://<deployment>.convex.site/v1/artifacts \
  -H "Authorization: Bearer <api-key>" \
  -H "Content-Type: text/html" \
  -d '<html><body><h1>Hello from The Artifact</h1></body></html>'
```

The response should include a public `/a/:id` URL.

## 7. Production Notes

- Use production OAuth callback URLs for the production Convex site URL.
- If you enable paid plans, use live Stripe keys only in production.
- If you enable paid plans, point Stripe webhooks at
  `https://<deployment>.convex.site/stripe/webhook`.
- Set `NEXT_PUBLIC_APP_URL` and Convex `SITE_URL` to the same production origin.
- Keep `.env.local`, `.factory/`, private deployment notes, and generated
  validation evidence out of git.
