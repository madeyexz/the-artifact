# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this project is

**my-site.io** — an API-first HTML hosting service for AI agents. Users POST raw HTML (or a JSON-render spec) via REST API and get back a public URL. Includes a Next.js dashboard for managing artifacts, API keys, and billing.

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
bunx tsc --noEmit

# Lint
bunx next lint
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

API key auth: keys are hashed (`convex/_lib/apiKeyUtils.ts`) and looked up via `users.by_apiKeyHash` index. This is NOT Convex Auth — it's a separate API key system for the REST API.

### Auth

Two separate auth mechanisms:
- **Dashboard auth**: Convex Auth with GitHub OAuth (`convex/auth.ts`, `middleware.ts`). Used by the Next.js frontend.
- **API auth**: Bearer token API keys. Generated/regenerated from the dashboard, hashed and stored on the user record.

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

## Skill routing

When the user's request matches an available skill, ALWAYS invoke it using the Skill
tool as your FIRST action. Do NOT answer directly, do NOT use other tools first.
The skill has specialized workflows that produce better results than ad-hoc answers.

Key routing rules:
- Product ideas, "is this worth building", brainstorming → invoke office-hours
- Bugs, errors, "why is this broken", 500 errors → invoke investigate
- Ship, deploy, push, create PR → invoke ship
- QA, test the site, find bugs → invoke qa
- Code review, check my diff → invoke review
- Update docs after shipping → invoke document-release
- Weekly retro → invoke retro
- Design system, brand → invoke design-consultation
- Visual audit, design polish → invoke design-review
- Architecture review → invoke plan-eng-review
- Save progress, checkpoint, resume → invoke checkpoint
- Code quality, health check → invoke health
