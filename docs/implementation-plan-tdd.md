# Implementation Plan: TDD

> Historical MVP implementation plan. The current codebase has since moved to
> Convex Auth, Stripe billing, and additional asset types beyond HTML artifacts.

## Objective

Build the MVP as a narrow, test-first API product:

- account verification via magic link
- API key issuance and rotation
- authenticated artifact create, update, list, and delete
- public artifact serving on an isolated origin
- free-tier quotas, rate limits, and basic abuse controls

The goal is a system that is small, predictable, and easy to verify end to end.

## Development Principles

1. Write tests for behavior first.
2. Keep public interfaces stable and minimal.
3. Build the deploy path before growth features.
4. Treat hosted HTML as hostile by default.
5. Prefer one obvious path over optionality in MVP.

## Proposed Repository Layout

```text
/
├── app/                          # Next.js app
│   ├── (marketing)/
│   ├── auth/
│   ├── dashboard/
│   └── api/
├── convex/
│   ├── schema.ts
│   ├── users.ts
│   ├── artifacts.ts
│   ├── auth.ts
│   ├── billing.ts
│   └── events.ts
├── lib/
│   ├── api-key.ts
│   ├── quotas.ts
│   ├── rate-limit.ts
│   ├── validation.ts
│   └── env.ts
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
└── docs/
```

## Test Strategy

### Unit tests

Use unit tests for:

- API key hashing and comparison
- artifact ID generation rules
- HTML payload validation
- quota decisions
- rate-limit decisions
- plan entitlement logic

### Integration tests

Use integration tests for:

- Convex mutations and queries
- API route authentication behavior
- artifact CRUD behavior
- billing webhook state transitions

### End-to-end tests

Use end-to-end tests for:

- email verification to API key issuance
- curl-based artifact create flow
- update existing artifact flow
- expired artifact behavior
- plan upgrade impact on quotas

## Build Order

## Phase 0: Scaffold

### Deliverables

- Next.js app bootstrapped
- Convex project connected
- base schema file present
- test runner configured
- environment variable validation in place

### Write tests first

- app starts with required env vars present
- app fails fast with missing required env vars
- schema compiles and basic queries can run in local dev

### Exit criteria

- local app boots
- local tests run in CI mode

## Phase 1: Data Model and Auth Primitives

### Deliverables

- `users` schema
- `artifacts` schema
- `events` schema
- API key hash utility
- API key generation utility

### Write tests first

- generating an API key returns the expected format
- API keys are not stored in plaintext
- comparing a valid key against a hash succeeds
- comparing an invalid key fails
- user records default to free plan

### Implementation notes

- API keys should be random, opaque, and prefixed consistently
- use constant-time comparison where applicable

### Exit criteria

- unit tests for auth primitives pass
- schema supports future auth and artifact queries

## Phase 2: Magic Link Verification and API Key Issuance

### Deliverables

- email capture form
- magic link verification flow
- authenticated screen that shows API key once
- API key regeneration endpoint

### Write tests first

- unverified email cannot receive an API key
- verified user can receive an API key
- regenerating a key invalidates the previous key
- API key display is one-time only from the normal UI flow

### Implementation notes

- keep this web flow minimal
- avoid building a complex dashboard before core hosting works

### Exit criteria

- verified user can obtain a working API key
- old keys stop working after regeneration

## Phase 3: Artifact Create API

### Deliverables

- `POST /v1/artifacts`
- raw HTML validation
- storage write to Convex
- artifact record creation
- success response with public URL

### Write tests first

- request without bearer token returns `401`
- request with invalid key returns `401`
- request with non-HTML content type returns `415` or validation error
- request exceeding size limit returns `413`
- valid request creates storage object and artifact record
- free-tier user over quota receives paywall response
- successful create emits `artifact_created` event

### Implementation notes

- keep request contract narrow: raw HTML bytes only
- do not add multipart support in MVP unless required by a concrete user need

### Exit criteria

- curl request can create an artifact locally
- all create-path tests pass

## Phase 4: Public Artifact Serving

### Deliverables

- configured public artifact serving path
- fetch from storage
- not-found and expired responses
- non-blocking view tracking

### Write tests first

- existing artifact returns `200` and correct content type
- missing artifact returns `404`
- expired artifact returns `404`
- deleted artifact returns `404`
- serving an artifact increments view metrics asynchronously or via fire-and-forget path

### Implementation notes

- keep the serving origin isolated from app and API origins
- do not attach app auth cookies to artifact responses

### Exit criteria

- public artifact URL works reliably in browser
- no auth state crosses onto artifact origin

## Phase 5: Update, List, and Delete

### Deliverables

- `PUT /v1/artifacts/:id`
- `GET /v1/artifacts`
- `DELETE /v1/artifacts/:id`

### Write tests first

- owner can update owned artifact
- non-owner cannot update artifact
- owner can list only their artifacts
- owner can delete owned artifact
- deleted artifact no longer serves publicly
- successful update emits `artifact_updated`
- successful delete emits `artifact_deleted`

### Implementation notes

- delete can be soft delete in MVP
- list response should stay minimal

### Exit criteria

- authenticated CRUD flow works end to end

## Phase 6: Quotas, Rate Limits, and Abuse Controls

### Deliverables

- free-tier active artifact limit
- artifact expiry enforcement
- per-key rate limit
- optional per-IP throttle for public abuse points
- admin takedown mutation
- abuse-report contact path

### Write tests first

- free user exceeding active artifact limit gets blocked
- expired free artifact is not served
- rate-limited client receives throttle response
- takedown hides artifact immediately
- abuse report creates an internal record or notification

### Implementation notes

- Convex components can implement the mechanical rate-limit layer
- rate limiting is necessary but not sufficient; retain manual takedown capability

### Exit criteria

- product can survive basic public posting without obvious abuse failure modes

## Phase 7: Billing

### Deliverables

- Stripe checkout link
- webhook handler
- plan state updates
- entitlement checks wired into quota logic

### Write tests first

- valid subscription create event upgrades user to Pro
- cancel or expire event downgrades user to free
- upgraded user bypasses free-tier artifact expiry
- invalid webhook signature is rejected

### Implementation notes

- link billing identity to verified account state
- avoid relying on ambiguous email matching alone if the provider supports stronger linkage

### Exit criteria

- plan changes affect entitlements correctly

## Phase 8: Marketing Site and Docs

### Deliverables

- landing page
- curl examples
- explanation of product value for agent workflows
- minimal dashboard page showing account status and API key regeneration

### Write tests first

- landing page renders key value proposition and curl example
- docs example request matches current API contract
- signup form submits and reaches verification flow

### Exit criteria

- user can discover the product, create an account, and complete a first deploy from the docs

## Acceptance Test Matrix

### Happy path

1. User signs up with email.
2. User verifies email with magic link.
3. User receives API key.
4. User exports `ARTIFACT_API_KEY`.
5. User uploads `index.html` with curl.
6. API returns artifact URL.
7. Browser opens artifact URL successfully.
8. User updates same artifact ID with a second curl request.
9. Same URL now serves new HTML.

### Key failure cases

1. Invalid key
2. Missing key
3. Oversized HTML payload
4. Free-tier quota exceeded
5. Expired artifact fetch
6. Update attempt by non-owner
7. Deleted artifact fetch
8. Invalid billing webhook signature

## Suggested Milestones

### Milestone 1

Phase 0 through Phase 3 complete.

Outcome:

Authenticated create API works locally and in preview environments.

### Milestone 2

Phase 4 and Phase 5 complete.

Outcome:

The core product is usable end to end.

### Milestone 3

Phase 6 complete.

Outcome:

The MVP is safe enough for controlled external testing.

### Milestone 4

Phase 7 and Phase 8 complete.

Outcome:

The MVP is ready for public launch and paid plan validation.

## Definition of Done

The MVP is done when all of the following are true:

- A verified user can obtain an API key.
- A curl request can create a public artifact URL.
- A second curl request can update the same artifact.
- Free-tier limits are enforced correctly.
- Public artifacts are served from an isolated origin.
- Rate limits and takedown controls exist.
- Billing webhooks correctly change plan entitlements.
- The docs are sufficient for a new user to succeed without manual help.
