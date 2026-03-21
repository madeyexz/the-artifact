# Deployment Guide

## Environments

| | Dev | Prod |
|---|---|---|
| **Frontend URL** | `dev.my-site.io` | `www.my-site.io` |
| **Convex deployment** | `helpful-cobra-361` | `adjoining-bison-868` |
| **Stripe mode** | Test/sandbox (`sk_test_...`) | Live (`sk_live_...`) |
| **DEV_MAGIC_LINK_TOKEN** | `true` (bypasses email) | Not set |
| **Vercel environment** | Preview (`dev` branch) | Production (`main` branch) |

## Development workflow

Work on the `dev` branch. Your `.env.local` points at the dev Convex deployment, so `bun dev` on localhost:3001 uses dev data.

```bash
# Switch to dev branch
git checkout dev

# Terminal 1: Convex backend (dev)
bunx convex dev

# Terminal 2: Next.js frontend
bun dev
```

## Deploy workflow

### Push to staging (`dev.my-site.io`)

Push the `dev` branch. Vercel auto-deploys a preview build with dev Convex URLs.

```bash
git push origin dev
```

### Promote to prod (`www.my-site.io`)

When staging looks good, merge `dev` into `main` and deploy Convex functions to prod.

```bash
git checkout main
git merge dev
git push origin main
bunx convex deploy
```

### Important

Convex functions and Vercel frontend are deployed **independently**. If you add a new Convex function and use it in the frontend, you need to deploy both:

1. `bunx convex deploy` — pushes functions to prod Convex
2. `git push origin main` — deploys frontend to prod Vercel

## Environment variables

### Convex env vars

Set via `bunx convex env set` (dev) or `bunx convex env set --prod` (prod). These live on Convex's servers, not in the repo.

| Var | Dev | Prod |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | `https://dev.my-site.io` | `https://www.my-site.io` |
| `STRIPE_SECRET_KEY` | `sk_test_...` | `sk_live_...` |
| `STRIPE_WEBHOOK_SECRET` | Sandbox signing secret | Live signing secret |
| `STRIPE_PRO_PRICE_ID` | Test price ID | Live price ID |
| `RESEND_API_KEY` | Same key | Same key |
| `POSTHOG_API_KEY` | Same key | Same key |
| `ADMIN_SECRET` | Same key | Same key |
| `DEV_MAGIC_LINK_TOKEN` | `true` | Not set |

### Vercel env vars

Set via `bunx vercel env add`. Scoped per environment.

| Var | Production | Preview (`dev` branch) |
|---|---|---|
| `NEXT_PUBLIC_CONVEX_URL` | `adjoining-bison-868.convex.cloud` | `helpful-cobra-361.convex.cloud` |
| `NEXT_PUBLIC_CONVEX_SITE_URL` | `adjoining-bison-868.convex.site` | `helpful-cobra-361.convex.site` |

### Local `.env.local`

Points at dev Convex. Not committed to git.

```bash
NEXT_PUBLIC_CONVEX_URL=https://helpful-cobra-361.convex.cloud
NEXT_PUBLIC_CONVEX_SITE_URL=https://helpful-cobra-361.convex.site
CONVEX_DEPLOYMENT=dev:helpful-cobra-361
```

## Stripe webhook endpoints

| Environment | Webhook URL | Mode |
|---|---|---|
| Dev | `https://helpful-cobra-361.convex.site/stripe/webhook` | Test |
| Prod | `https://adjoining-bison-868.convex.site/stripe/webhook` | Live |

Both subscribe to: `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`.

## Running tests

```bash
bun test:once     # All tests
bunx tsc --noEmit # Type check
bun lint          # ESLint
```
