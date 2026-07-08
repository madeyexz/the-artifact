# Validation Contracts: Marketing & Cross-Area Flows

> Historical cross-area contracts. The current app uses Convex Auth with GitHub
> and Google OAuth, and the current API surface extends beyond artifact CRUD.

## Area: Marketing

### VAL-MKT-001: Landing page renders value proposition
The landing page at `The Artifact` must display a clear value-proposition statement that communicates the core product concept: send HTML in one request, receive a live public URL immediately.

**Pass condition:** The rendered page contains text conveying "one-request static hosting for agents" or equivalent positioning copy visible without scrolling or interaction.
**Fail condition:** The landing page loads but the value proposition is absent, truncated, or hidden behind an interaction.
**Evidence:** Screenshot or DOM snapshot of the landing page hero section; text content assertion against expected positioning copy.

### VAL-MKT-002: Landing page renders curl example
The landing page must display a working `curl` command example that demonstrates the artifact creation flow, including the `POST /v1/artifacts` endpoint, the `Authorization: Bearer` header, the `Content-Type: text/html` header, and a `--data-binary` payload reference.

**Pass condition:** A `<code>` or `<pre>` block is present on the landing page containing a `curl` command that matches the current API contract (method, endpoint path, required headers).
**Fail condition:** The curl example is missing, uses an outdated endpoint, or omits required headers.
**Evidence:** DOM query for the curl code block; string comparison of endpoint URL, HTTP method, and header names against the API spec.

### VAL-MKT-003: Landing page renders signup CTA
The landing page must include a visible call-to-action element (button or link) that directs the user toward the signup/email-capture flow.

**Pass condition:** A clickable element with signup intent (e.g., "Get Started", "Sign Up", "Try It") is visible on the landing page and has an `href` or click handler that navigates to the auth/signup flow.
**Fail condition:** No signup CTA is present, or the CTA is not visible without scrolling past the fold, or it links to a dead route.
**Evidence:** DOM query for the CTA element; assertion that its target route exists and is reachable.

### VAL-MKT-004: Signup form submits and reaches verification flow
When a user enters a valid email address into the signup form on the landing page (or the page it navigates to) and submits it, the system must accept the submission and transition the user into the email verification flow (magic link sent, confirmation UI shown).

**Pass condition:** After submitting a valid email, the UI displays a confirmation message indicating a verification email has been sent (e.g., "Check your email") and no client-side error is shown.
**Fail condition:** Form submission produces an error, hangs indefinitely, or does not transition to the verification confirmation state.
**Evidence:** Network request log showing a successful POST to the signup/magic-link endpoint (2xx response); screenshot of the post-submission confirmation UI.

### VAL-MKT-005: Docs page shows curl examples matching actual API contract
The documentation page must display curl examples for all four API endpoints. Each example must use the correct HTTP method, endpoint path, headers, and response shape as defined in the product spec.

**Pass condition:** Docs page contains curl examples for `POST /v1/artifacts`, `PUT /v1/artifacts/:id`, `GET /v1/artifacts`, and `DELETE /v1/artifacts/:id`. Each example's method, URL path, and `Authorization` header match the live API contract.
**Fail condition:** Any endpoint is missing a curl example, or any example uses an incorrect method, path, or header name.
**Evidence:** DOM extraction of all curl code blocks; field-by-field comparison against the API surface definition in the product spec.

### VAL-MKT-006: Docs page shows all CRUD endpoints
The documentation page must enumerate all four API endpoints: POST (create), PUT (update), GET (list), and DELETE (delete) with their paths and a brief description of behavior.

**Pass condition:** All four endpoints are listed with correct HTTP methods and paths: `POST /v1/artifacts`, `PUT /v1/artifacts/:id`, `GET /v1/artifacts`, `DELETE /v1/artifacts/:id`.
**Fail condition:** Any endpoint is omitted or listed with an incorrect method or path.
**Evidence:** Full-text scan of the docs page content; checklist verification of all four endpoints.

### VAL-MKT-007: Navigation from landing page to signup
A user on the landing page can navigate to the signup/account-creation flow using visible in-page navigation (links, buttons, or menu items) without manually editing the URL.

**Pass condition:** Starting from the landing page, clicking the signup CTA or a navigation link reaches the signup form within one click.
**Fail condition:** The signup page is only reachable by typing its URL directly; no navigation path exists from the landing page.
**Evidence:** Click-path trace from landing page to signup form; screenshot of each step.

### VAL-MKT-008: Navigation from landing page to docs
A user on the landing page can navigate to the documentation page using visible in-page navigation (links, buttons, or menu items) without manually editing the URL.

**Pass condition:** Starting from the landing page, clicking a "Docs" or "Documentation" link in the navigation or body reaches the docs page within one click.
**Fail condition:** The docs page is only reachable by typing its URL directly; no navigation path exists from the landing page.
**Evidence:** Click-path trace from landing page to docs page; screenshot of each step.

## Cross-Area Flows

### VAL-CROSS-001: Full happy path — signup through first artifact view
A new user completes the entire onboarding and first-deploy journey: sign up with email → verify via magic link → receive API key → use curl to create an artifact → visit the returned artifact URL → see the uploaded HTML rendered in the browser.

**Pass condition:** All steps complete without error. The final artifact URL returns HTTP 200 with `Content-Type` containing `text/html`, and the response body matches the uploaded HTML content.
**Fail condition:** Any step fails, returns an error, or the artifact URL does not serve the uploaded HTML.
**Evidence:** Sequential log of each step's HTTP request/response (signup POST, verification, API key retrieval, artifact POST, artifact GET); final browser screenshot of the artifact URL; response body diff against uploaded HTML.

### VAL-CROSS-002: Update flow — same URL serves new content after PUT
A user creates an artifact via `POST /v1/artifacts`, notes the returned URL, then updates the artifact via `PUT /v1/artifacts/:id` with different HTML. The same artifact URL now serves the new HTML content.

**Pass condition:** After the PUT request succeeds (2xx with `"updated": true`), a GET to the artifact URL returns the new HTML content, not the original.
**Fail condition:** The artifact URL still serves the old HTML after a successful update, or the PUT request fails.
**Evidence:** HTTP response body of the artifact URL before and after the PUT; diff showing content changed; PUT response payload.

### VAL-CROSS-003: Delete flow — artifact URL returns 404 after DELETE
A user creates an artifact, then deletes it via `DELETE /v1/artifacts/:id`. After deletion, the public artifact URL returns a 404 response.

**Pass condition:** After a successful DELETE (2xx response), a GET to the artifact URL returns HTTP 404.
**Fail condition:** The artifact URL still returns 200 and serves content after deletion, or the DELETE request fails for the owner.
**Evidence:** DELETE response status; subsequent GET response status code and body from the artifact URL.

### VAL-CROSS-004: Quota enforcement — free-tier limit enforced, Pro upgrade unblocks
A free-tier user creates 3 artifacts (the free-tier limit). A 4th `POST /v1/artifacts` request is rejected with a paywall/quota-exceeded response. The user then upgrades to the Pro plan. After the upgrade is effective, a 4th `POST /v1/artifacts` request succeeds.

**Pass condition:** The 4th artifact creation is blocked with an appropriate error response (e.g., 402 or 403 with a paywall message) while on the free plan. After upgrading to Pro, the same request succeeds and returns a valid artifact URL.
**Fail condition:** The 4th artifact is allowed on the free plan, or the 4th artifact is still blocked after a successful Pro upgrade.
**Evidence:** HTTP responses for artifact creation attempts 1–4 (pre-upgrade); plan upgrade confirmation; HTTP response for the 4th attempt post-upgrade; user record showing `plan: "pro"`; `paywall_hit` event recorded for the blocked attempt; `plan_upgraded` event recorded.

### VAL-CROSS-005: Expiry flow — free-tier artifact expires and returns 404
A free-tier user creates an artifact. After the configured expiry period (e.g., 24 hours), the artifact URL returns 404 instead of the HTML content.

**Pass condition:** Immediately after creation, the artifact URL returns 200 with correct HTML. After the expiry period elapses (or after time is simulated/fast-forwarded past `expiresAt`), the same URL returns 404.
**Fail condition:** The artifact URL still returns 200 after the expiry period, or the artifact expires prematurely before the configured period.
**Evidence:** Artifact record showing `expiresAt` timestamp; GET response immediately after creation (200); GET response after expiry (404); timestamps of both requests relative to `expiresAt`.

### VAL-CROSS-006: Auth enforcement — unauthenticated API requests return 401
All authenticated API endpoints (`POST /v1/artifacts`, `PUT /v1/artifacts/:id`, `GET /v1/artifacts`, `DELETE /v1/artifacts/:id`) reject requests that lack a valid `Authorization: Bearer` header with HTTP 401.

**Pass condition:** Each of the four endpoints returns 401 when called without an `Authorization` header, and also returns 401 when called with an invalid/expired API key.
**Fail condition:** Any endpoint returns a 2xx or non-401 error for unauthenticated or invalidly-authenticated requests.
**Evidence:** HTTP response status codes for all four endpoints called without auth header (8 requests total: 4 without header, 4 with invalid key).

### VAL-CROSS-007: First-visit flow — homepage to first deployed artifact via docs
A brand-new user lands on the homepage, signs up via the CTA, receives an API key, navigates to the docs page, copies the curl example from docs, executes it, and successfully deploys their first artifact.

**Pass condition:** The user can complete the entire journey using only visible navigation and the curl example from the docs page — no external instructions needed. The curl command from docs, with the user's actual API key substituted, creates an artifact and returns a working public URL.
**Fail condition:** The docs curl example is incorrect or incomplete (wrong endpoint, missing headers), navigation between pages is broken, or the resulting artifact URL does not work.
**Evidence:** Step-by-step click-path screenshots from homepage → signup → API key → docs; the exact curl command copied from docs; the API response from executing it; browser screenshot of the resulting artifact URL.

### VAL-CROSS-008: API key regeneration — old key stops working, artifacts remain accessible
A user creates an artifact using API key `key1`. The user regenerates their API key (receiving `key2`). Subsequent API requests using `key1` return 401. The previously created artifact remains publicly accessible at its URL.

**Pass condition:** After regeneration, `key1` returns 401 on all API endpoints. `key2` succeeds on all API endpoints. The artifact created with `key1` is still served at its public URL with HTTP 200.
**Fail condition:** `key1` still works after regeneration, or `key2` does not work, or the artifact created with `key1` becomes inaccessible.
**Evidence:** API response using `key1` before regeneration (200); regeneration response; API response using `key1` after regeneration (401); API response using `key2` after regeneration (200); artifact URL GET response (200) with correct HTML content.

### VAL-CROSS-009: Navigability — all important pages reachable via navigation
Every important user-facing page (landing page, signup/auth, docs, dashboard/account) is reachable from the landing page via visible navigation elements (header nav, footer links, in-page CTAs) within at most two clicks. No important page requires manually typing a URL.

**Pass condition:** Starting from the landing page, every target page can be reached via a click-path of ≤2 steps using visible, rendered navigation elements. Target pages: signup/auth page, docs page, dashboard/account page (when authenticated).
**Fail condition:** Any target page is unreachable via navigation from the landing page within two clicks, or a navigation link points to a 404/error page.
**Evidence:** Navigation graph showing click-paths from the landing page to each target page; screenshots of each navigation step; HTTP status of each target page.
