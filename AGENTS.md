# AGENTS.md

Agent-facing guide for `mysite-artifact`.

## Project Overview

`mysite-artifact` is an API-first hosting service for five workspace asset types:
- HTML artifacts served at `/a/:id`
- routed app specs served at `/app/:id`
- uploaded images served at `/i/:id`
- raw CSV files served at `/c/:id`
- reusable JSON datasets served at `/d/:workspaceId/:name.json`

The stack is:
- Next.js 15 / React 19 for the frontend and public docs
- Convex for data, auth, storage, HTTP actions, and public asset serving
- Hono inside Convex HTTP actions for the REST API
- `@json-render/*` for hosted multi-page app specs

## Convex Rules

<!-- convex-ai-start -->
This project uses [Convex](https://convex.dev) as its backend.

When working on Convex code, **always read `convex/_generated/ai/guidelines.md` first** for important guidelines on how to correctly use Convex APIs and patterns. The file contains rules that override what you may have learned about Convex from training data.

Convex agent skills for common tasks can be installed by running `npx convex ai-files install`.
<!-- convex-ai-end -->

Use these repo-specific conventions:
- Add schema changes in [`convex/schema.ts`](/Users/ianhsiao/Developer/mysite-artifact/convex/schema.ts).
- Put asset/business logic in focused Convex modules like [`convex/artifacts.ts`](/Users/ianhsiao/Developer/mysite-artifact/convex/artifacts.ts), [`convex/apps.ts`](/Users/ianhsiao/Developer/mysite-artifact/convex/apps.ts), [`convex/images.ts`](/Users/ianhsiao/Developer/mysite-artifact/convex/images.ts), [`convex/csvFiles.ts`](/Users/ianhsiao/Developer/mysite-artifact/convex/csvFiles.ts), and [`convex/datasets.ts`](/Users/ianhsiao/Developer/mysite-artifact/convex/datasets.ts).
- Put REST and public-serving routes in [`convex/http.ts`](/Users/ianhsiao/Developer/mysite-artifact/convex/http.ts).
- Regenerate Convex bindings after adding or renaming modules with `bunx convex codegen`.

## Important Paths

- [`convex/http.ts`](/Users/ianhsiao/Developer/mysite-artifact/convex/http.ts): public REST API and public asset serving routes
- [`convex/schema.ts`](/Users/ianhsiao/Developer/mysite-artifact/convex/schema.ts): data model and indexes
- [`app/docs/page.tsx`](/Users/ianhsiao/Developer/mysite-artifact/app/docs/page.tsx): public API reference page
- [`README.md`](/Users/ianhsiao/Developer/mysite-artifact/README.md): external product and API overview
- [`app/app/[appId]/[[...slug]]/page.tsx`](/Users/ianhsiao/Developer/mysite-artifact/app/app/[appId]/[[...slug]]/page.tsx): hosted app SSR entry point

## Commands

- `bun install`
- `bunx convex dev`
- `bunx convex codegen`
- `bun dev`
- `bun test:once`
- `bun run build`

## Working Conventions

- Treat new externally accessible capabilities as product surface area: update the backend, tests, `README.md`, and the public docs page together.
- Prefer matching the existing asset patterns for auth, rate limiting, idempotency, analytics, and public URL behavior.
- Keep public write APIs workspace-authenticated and public read URLs explicit.
- When adding new agent-usable endpoints, document the request and response shape with copy-paste examples.

## Testing Expectations

- Add focused Convex HTTP tests under `convex/*.test.ts` for new endpoints and public serving behavior.
- Run at least the feature-specific tests plus `bun run build` before considering the change done.
- If Convex references fail typechecking after a new module is added, run `bunx convex codegen` and include the updated generated types if they are tracked.
