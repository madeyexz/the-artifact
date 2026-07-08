# Product Spec: the-artifact MVP

> Historical MVP spec. The current implementation has grown beyond this
> original plan; see `README.md` for the current product surface.

## Summary

`the-artifact` is an API-first static hosting service for AI agents and automation workflows.

The core value proposition is simple:

1. Send a single HTTP request containing HTML.
2. Receive a live public URL immediately.
3. Optionally update the same URL with a later request.

The product is for developers building agents, tools, and CI workflows. It is not a website builder, CMS, or team collaboration tool.

## Product Positioning

### One-line positioning

One-request static hosting for agents.

### Expanded positioning

AI agents, code interpreters, and automation systems often generate HTML artifacts that need to be shared immediately. Existing options either require a full project workflow, a deploy toolchain, or a human-friendly dashboard flow.

`the-artifact` removes that friction. A caller can upload HTML in one request and get back a public URL. That is the entire product.

## Problem

Agents can generate HTML quickly, but they do not have a fast, standard, low-friction way to publish the result and share it with a human.

Current options are poor fits:

- Static site hosts assume a project, repo, or deploy pipeline.
- Storage products return raw file URLs instead of a clean artifact URL.
- Developer tools are optimized for humans using CLIs, dashboards, or git workflows.
- Many workflows need update-in-place semantics so a shared URL remains stable while the agent iterates.

## Goals

- Accept a single HTML document over HTTP.
- Return a public URL in the same response.
- Support updating an existing artifact without changing the URL.
- Keep the integration surface trivial enough for curl, shell scripts, CI jobs, and agents.
- Validate demand with a narrow, reliable MVP.

## Non-Goals

- No general-purpose website hosting.
- No multi-file deploys in MVP.
- No custom domains in MVP.
- No GUI deploy flow in MVP.
- No team accounts or RBAC in MVP.
- No artifact version history or rollback in MVP.
- No advanced analytics dashboard in MVP.

## Target Users

### Primary user

A developer building agents, internal tools, CI automation, or AI-assisted workflows.

### Secondary user

A technical operator who needs to publish generated HTML for review, demos, reports, or handoff.

### Viewer

The viewer of a hosted artifact is not the customer. They simply open the resulting public URL.

## Jobs To Be Done

- When my agent produces an HTML artifact, I want to publish it in one request so I can immediately share the result.
- When my workflow re-runs, I want to update the same public URL so I do not need to resend links.
- When I test agent workflows, I want a tool that works with plain HTTP and does not require an SDK.

## MVP User Experience

### Create account

1. User visits `The Artifact`.
2. User signs in with GitHub or Google.
3. User generates an API key from the dashboard.
5. User stores the key in an environment variable such as `ARTIFACT_API_KEY`.

### Deploy artifact

```bash
curl -s -X POST https://<deployment>.convex.site/v1/artifacts \
  -H "Authorization: Bearer $ARTIFACT_API_KEY" \
  -H "Content-Type: text/html; charset=utf-8" \
  --data-binary @index.html
```

Response:

```json
{
  "id": "a8f3k2",
  "url": "https://<deployment>.convex.site/a/a8f3k2"
}
```

### Update artifact

```bash
curl -s -X PUT https://<deployment>.convex.site/v1/artifacts/a8f3k2 \
  -H "Authorization: Bearer $ARTIFACT_API_KEY" \
  -H "Content-Type: text/html; charset=utf-8" \
  --data-binary @index.html
```

Response:

```json
{
  "id": "a8f3k2",
  "url": "https://<deployment>.convex.site/a/a8f3k2",
  "updated": true
}
```

## Core Product Requirements

### Functional requirements

1. The system must issue an API key to a verified user account.
2. The system must accept raw HTML uploads over HTTP.
3. The system must return a public URL synchronously after a successful upload.
4. The system must serve the uploaded HTML at a public artifact origin.
5. The system must allow an owner to update an existing artifact by ID.
6. The system must enforce free-tier quotas.
7. The system must support deleting an artifact.
8. The system must list a user’s artifacts in a minimal authenticated endpoint.

### Reliability requirements

1. Successful deploy requests should complete fast enough to feel interactive for shell use.
2. Artifact reads must not depend on slow, blocking analytics writes.
3. Failed writes must not expose partially created artifact records.

### Security requirements

1. Hosted artifacts must be served from an origin isolated from the marketing site and API.
2. The artifact origin must not share auth cookies with the app or API.
3. API keys must never be stored in plaintext after display.
4. Artifact ownership must be enforced on update, list, and delete operations.
5. The system must enforce request size limits and request throttles.
6. The system must provide an abuse-report path and a fast administrative takedown flow.

## Architecture

### Public surfaces

- `<app-origin>`: marketing site, account entry flow, dashboard, docs, and app SSR routes
- `<convex-site>/v1/*`: authenticated API
- `<convex-site>/a/*`: public artifact serving

### Core stack

- Frontend: Next.js on Vercel
- Backend and storage: Convex
- Billing: Stripe
- Product analytics: PostHog

### Key design decision

Artifacts are treated as untrusted HTML and are therefore served on a separate origin from the app and API.

This is a hard product constraint, not a future enhancement.

## Authentication Model

### Web authentication

- Convex Auth with GitHub and Google OAuth
- No password auth

### API authentication

- Bearer API key only
- API key shown once after verified login or regeneration
- Stored server-side as a one-way hash

### Why this model

- Simple for humans to onboard
- Simple for agents and shell scripts to use
- Avoids fragile session-based auth for API traffic
- Keeps auth state off the artifact origin

## Data Model

### users

```ts
{
  email: string;
  emailVerifiedAt?: number;
  apiKeyHash?: string;
  plan: "free" | "pro";
  stripeCustomerId?: string;
  createdAt: number;
  updatedAt: number;
}
```

### artifacts

```ts
{
  artifactId: string;
  ownerId: Id<"users">;
  storageId: Id<"_storage">;
  createdAt: number;
  updatedAt: number;
  expiresAt?: number;
  deletedAt?: number;
  viewCount: number;
  lastViewedAt?: number;
}
```

### events

```ts
{
  type:
    | "signup_verified"
    | "api_key_issued"
    | "artifact_created"
    | "artifact_updated"
    | "artifact_viewed"
    | "paywall_hit"
    | "plan_upgraded"
    | "artifact_deleted";
  userId?: Id<"users">;
  artifactId?: string;
  metadata?: Record<string, unknown>;
  timestamp: number;
}
```

## API Surface

### `POST /v1/artifacts`

Creates a new artifact from raw HTML.

Request:

- Header: `Authorization: Bearer <api-key>`
- Header: `Content-Type: text/html; charset=utf-8`
- Body: raw HTML bytes

Response:

```json
{
  "id": "a8f3k2",
  "url": "https://<deployment>.convex.site/a/a8f3k2"
}
```

### `PUT /v1/artifacts/:id`

Replaces HTML content for an existing artifact owned by the caller.

### `GET /v1/artifacts`

Returns the caller’s artifacts with minimal metadata.

### `DELETE /v1/artifacts/:id`

Soft-deletes an artifact owned by the caller.

### `GET /a/:id` on the Convex site URL

Serves the HTML for a public artifact if it exists and has not expired or been deleted.

## Free and Pro Plans

### Free

- Up to 3 active artifacts
- Artifact expiry after 24 hours
- Basic request quota

### Pro

- Higher or unlimited active artifact limit
- No automatic expiry
- Higher request quota

Custom slugs are intentionally deferred unless the early data shows clear demand.

## Abuse and Safety Controls

MVP must include the following controls:

- Maximum HTML payload size
- Per-key rate limit
- Per-IP safety throttle on unauthenticated endpoints
- Soft delete and admin takedown capability
- Basic abuse-report contact
- Minimal acceptable use policy before public launch

This is required because the product hosts public, user-supplied HTML.

## Observability and Metrics

### Track from day 1

- Verified signups
- API keys issued
- Artifacts created
- Artifacts updated
- Paywall hits
- Upgrades

### Useful derived metrics

- Time from verified signup to first artifact creation
- Percent of keys that create at least one artifact
- Percent of users who update an artifact at least once
- Conversion rate from paywall hit to paid plan

### Explicitly defer

- Rich per-artifact analytics dashboard
- Unique visitor logic
- Detailed attribution pipelines

## Success Criteria

The MVP is successful if it demonstrates all of the following:

- Users can complete first deploy from docs and curl alone.
- A meaningful fraction of verified users create at least one artifact.
- Some users update existing artifacts instead of only creating new ones.
- The product can survive basic public launch traffic and abuse attempts without manual firefighting.

## Open Questions

- Whether the artifact ID should remain opaque or support human-readable slugs later
- Whether free-tier expiry should be 24 hours, 72 hours, or based on inactivity
- Whether Pro should be introduced immediately or after validating repeated usage
