# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this project is

**The Artifact** — an API-first HTML hosting service for AI agents. Users POST raw HTML (or a JSON-render spec) via REST API and get back a public URL. Includes a Next.js dashboard for managing artifacts, API keys, and billing.

## Commands

```bash
# Install dependencies
bun install

# Run Next.js dev server (port 3001)
bun dev

# Run Convex backend (keep running alongside Next.js)
bunx convex dev

# Run all tests
bunx vitest run

# Run a single test file
bunx vitest run convex/__tests__/billing.test.ts

# Run tests in watch mode
bunx vitest

# Type check
bun run typecheck

# Build
bun run build
```

## Architecture

### Two runtimes

1. **Next.js 15 / React 19** — the frontend. Pages in `app/`, components in `components/`, shared client code in `lib/`. Deployed to Vercel.
2. **Convex** — the backend. All server logic lives in `convex/`. Deployed as Convex functions. The Convex "site URL" hosts the REST API; the Convex "cloud URL" hosts the real-time client protocol.

### REST API (Convex HTTP actions via Hono)

`convex/http.ts` defines the public API using Hono on top of `convex-helpers/server/hono`. Key routes:

- `POST/PUT/GET/DELETE /v1/artifacts` — artifact CRUD, authenticated via `Authorization: Bearer <api-key>`
- `GET /a/:id` — public artifact serving with sandbox headers
- `POST /stripe/webhook` — Stripe subscription webhooks
- `/admin/*` — admin takedown/abuse routes (protected by `ADMIN_SECRET`)

API key auth: current keys are hashed (`convex/_lib/apiKeyUtils.ts`) and stored in workspace-scoped `workspaceKeys` rows. This is NOT Convex Auth — it is a separate API key system for the REST API. Legacy user-level key fields remain only for compatibility.

### Auth

Two separate auth mechanisms:
- **Dashboard auth**: Convex Auth with GitHub and Google OAuth (`convex/auth.ts`, `middleware.ts`). Used by the Next.js frontend.
- **API auth**: Bearer token API keys. No-login and dashboard-created keys are hashed and stored in workspace-scoped `workspaceKeys` rows.

### Billing

Stripe integration via `@convex-dev/stripe` component (`convex/convex.config.ts`). Two plans: `free` (3 artifacts, 24h expiry) and `pro`. Subscription state synced via webhooks in `convex/billing.ts`.

### JSON Render

`convex/_lib/jsonRender.ts` — alternative to raw HTML. Agents send a structured JSON spec (`{ root, elements, meta }`) and the server renders it to sanitized HTML. Allowlisted tags only, no scripts.

### Analytics

Events tracked in the `events` table and forwarded to PostHog (`convex/posthog.ts`). The analytics module (`convex/_lib/analytics.ts`) handles actor IDs and metadata building.

### Testing

Two Vitest projects configured in `vitest.config.ts`:
- **`convex`**: tests in `convex/__tests__/*.test.ts`, runs in `edge-runtime` environment, uses `convex-test` for mocking Convex internals. Setup in `convex/__tests__/vitest.setup.ts`.
- **`frontend`**: tests in `tests/*.test.tsx`, runs in `jsdom` environment with React Testing Library.

<!-- convex-ai-start -->
This project uses [Convex](https://convex.dev) as its backend.

When working on Convex code, **always read `convex/_generated/ai/guidelines.md` first** for important guidelines on how to correctly use Convex APIs and patterns. The file contains rules that override what you may have learned about Convex from training data.

Convex agent skills for common tasks can be installed by running `npx convex ai-files install`.
<!-- convex-ai-end -->

## Design System

Always read `DESIGN.md` before making any visual or UI decision. All typography, colors, spacing, layout, motion, and component rules are defined there. Do not deviate without explicit user approval.

When reviewing or generating UI code, flag anything that doesn't match `DESIGN.md` — especially: rounded corners (default is `0`), gradient buttons, blue/purple accents (we use signal orange only), Inter/Roboto fonts, glow/blur decoration, centered heroes.
