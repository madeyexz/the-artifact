## Area: Authentication

> Historical auth/dashboard contracts. The current app uses Convex Auth with
> GitHub and Google OAuth, not the original email magic-link-only MVP flow.

### VAL-AUTH-001: Email signup form submission
User visits `The Artifact`, enters a valid email address, and submits the signup form. The system accepts the input and displays a confirmation message (e.g., "Check your email for a magic link").
Pass: Form submission succeeds, confirmation UI is displayed, no console errors.
Fail: Form errors, crashes, or shows no feedback after submission.
Evidence: screenshot of confirmation state, network call to backend (mutation or action that triggers email), console-errors panel.

### VAL-AUTH-002: Email validation on signup form
User submits the signup form with an invalid email (empty string, missing `@`, whitespace-only, script injection attempt). The system rejects the input client-side or server-side and displays a clear validation error without creating a user record.
Pass: Validation error shown, no user record created, no magic link sent.
Fail: Form submits successfully with invalid email, or no error message shown.
Evidence: screenshot of validation error, network calls (should be blocked or return 4xx), database state showing no new user.

### VAL-AUTH-003: Magic link email delivery
After a valid email submission, the system sends a magic link email to the provided address. The email contains a single-use verification URL pointing to the auth verification endpoint.
Pass: Email is delivered (or queued) containing a URL with a verification token.
Fail: No email sent, email contains no link, or link points to wrong endpoint.
Evidence: email delivery logs or test mailbox contents, verification URL structure.

### VAL-AUTH-004: Magic link click – successful verification
User clicks the magic link from their email. The system verifies the token, sets `emailVerifiedAt` on the user record, and redirects the user to an authenticated screen showing their API key.
Pass: User lands on authenticated page, `emailVerifiedAt` is populated, API key is displayed.
Fail: Verification fails, user stays unauthenticated, or no API key shown.
Evidence: screenshot of post-verification screen, network call showing successful verification response, database record showing `emailVerifiedAt` set.

### VAL-AUTH-005: API key displayed exactly once after initial verification
After successful email verification, the system displays the plaintext API key once. On subsequent page loads or navigation, the key is no longer visible in the UI (the system does not store it in a retrievable form).
Pass: Key is visible immediately after verification; refreshing or revisiting the page does not show the key again.
Fail: Key is shown on subsequent visits, or key is never shown at all.
Evidence: screenshot of key display on first load, screenshot of same page after refresh (key hidden), database record showing only `apiKeyHash` (no plaintext).

### VAL-AUTH-006: API key format and prefix
The generated API key follows a consistent format: prefixed (e.g., `msk_`), random, opaque, and of sufficient length for security.
Pass: Key matches expected prefix pattern and minimum length.
Fail: Key has no prefix, is too short, or contains predictable patterns.
Evidence: displayed key string, regex match against expected format.

### VAL-AUTH-007: API key stored as one-way hash only
After the API key is issued, the server stores only a one-way hash of the key. The plaintext key is not present in any database field, log, or server response after the initial display.
Pass: Database `apiKeyHash` field contains a hash; no field contains the plaintext key.
Fail: Plaintext key found in any stored record, log output, or subsequent API response.
Evidence: database query showing `apiKeyHash` value (not matching plaintext), server logs audit.

### VAL-AUTH-008: API key regeneration – new key issued
Authenticated user triggers API key regeneration from the dashboard. A new API key is generated and displayed once.
Pass: New key is shown in the UI, new `apiKeyHash` is stored in the database.
Fail: No new key displayed, or database hash is unchanged.
Evidence: screenshot of new key display, database record showing updated `apiKeyHash` and `updatedAt`.

### VAL-AUTH-009: API key regeneration – old key invalidated
After regeneration, the previous API key no longer authenticates API requests. Requests using the old key receive a `401 Unauthorized` response.
Pass: Request with old key returns `401`; request with new key returns `200` or expected success.
Fail: Old key still works after regeneration.
Evidence: network call with old key (401 response), network call with new key (success response).

### VAL-AUTH-010: API key regeneration – `api_key_issued` event emitted
Each key regeneration emits an `api_key_issued` event in the events table with the correct `userId` and `timestamp`.
Pass: Event record exists with type `api_key_issued` after regeneration.
Fail: No event recorded, or event has wrong type/userId.
Evidence: database query on `events` table filtered by type and userId.

### VAL-AUTH-011: Bearer token auth – valid key
API request to an authenticated endpoint (e.g., `POST /v1/artifacts`) with a valid `Authorization: Bearer <api-key>` header succeeds and returns the expected response.
Pass: Response status is `200` or `201` with correct body.
Fail: Response is `401` or other error despite valid key.
Evidence: curl command and response, network panel showing request/response headers and body.

### VAL-AUTH-012: Bearer token auth – invalid key
API request with an `Authorization: Bearer <wrong-key>` header is rejected.
Pass: Response status is `401 Unauthorized` with an error body.
Fail: Request succeeds or returns a status other than `401`.
Evidence: curl command and response showing `401`.

### VAL-AUTH-013: Bearer token auth – missing Authorization header
API request to an authenticated endpoint without any `Authorization` header is rejected.
Pass: Response status is `401 Unauthorized`.
Fail: Request succeeds or returns a different error.
Evidence: curl command (no `-H "Authorization: ..."`) and `401` response.

### VAL-AUTH-014: Bearer token auth – malformed Authorization header
API request with a malformed header (e.g., `Authorization: Basic <key>`, `Authorization: Bearer`, `Authorization: <key>` without scheme, empty string) is rejected.
Pass: Response status is `401 Unauthorized` for each malformed variant.
Fail: Any malformed header variant is accepted.
Evidence: curl commands with each malformed variant and their `401` responses.

### VAL-AUTH-015: Unverified email cannot receive API key
A user record exists but `emailVerifiedAt` is null. The system does not issue or display an API key for this user.
Pass: No API key shown in UI; no `apiKeyHash` set on the user record; any attempt to access authenticated endpoints fails.
Fail: API key is issued to an unverified user.
Evidence: database record showing null `emailVerifiedAt` and null `apiKeyHash`, screenshot of UI state.

### VAL-AUTH-016: Duplicate signup – same email submitted twice
User submits the signup form with an email that already has an existing user record. The system either re-sends a magic link (if unverified) or informs the user appropriately, without creating a duplicate user record.
Pass: No duplicate user record created; user receives appropriate feedback.
Fail: Duplicate user record created in the database, or system crashes.
Evidence: database query showing single user record for the email, screenshot of UI response.

### VAL-AUTH-017: Expired magic link
User clicks a magic link after its expiration window has passed. The system rejects the verification and shows an appropriate error, prompting the user to request a new link.
Pass: Verification fails gracefully with a user-friendly error message; `emailVerifiedAt` remains null.
Fail: Expired link successfully verifies the user, or system crashes on expired token.
Evidence: screenshot of error message, database record showing `emailVerifiedAt` still null.

### VAL-AUTH-018: Magic link token – single use
After a magic link token is used successfully, attempting to use it again (replaying the URL) does not re-authenticate or cause errors. The user is either redirected to the dashboard or shown a "link already used" message.
Pass: Second use of the same link does not create a new session or re-display the API key; user sees an appropriate response.
Fail: Token can be reused to re-verify or re-display the API key.
Evidence: screenshot of second click result, network response on replay.

### VAL-AUTH-019: Signup triggers `signup_verified` event
After successful email verification, a `signup_verified` event is recorded in the events table with the correct `userId` and `timestamp`.
Pass: Event record exists with type `signup_verified`.
Fail: No event recorded, or event has incorrect data.
Evidence: database query on `events` table.

### VAL-AUTH-020: Initial API key issuance triggers `api_key_issued` event
After the first API key is generated during verification, an `api_key_issued` event is recorded.
Pass: Event record exists with type `api_key_issued` and correct `userId`.
Fail: No event recorded.
Evidence: database query on `events` table.

### VAL-AUTH-021: Auth cookies not present on artifact origin
When serving a public artifact, no authentication cookies from the app origin are attached to the request or response.
Pass: Artifact response headers contain no `Set-Cookie` for auth tokens; browser does not send app cookies to artifact origin.
Fail: Auth cookies leak onto artifact origin.
Evidence: network panel showing request/response headers for artifact origin, cookie inspection.

### VAL-AUTH-022: Constant-time key comparison
The API key hash comparison uses a constant-time algorithm to prevent timing attacks. This is a code-level assertion verified by inspection or specific timing tests.
Pass: Hash comparison function uses `crypto.timingSafeEqual` or equivalent.
Fail: Standard string equality (`===`) used for hash comparison.
Evidence: code review of the comparison function in `lib/api-key.ts`.

### VAL-AUTH-023: API key not exposed in server logs
API key plaintext does not appear in any server-side log output (request logs, error logs, analytics events).
Pass: Grepping server logs for the plaintext key yields no results.
Fail: Plaintext key found in any log file or log stream.
Evidence: server log audit, grep results.

---

## Area: Dashboard

### VAL-DASH-001: Dashboard requires authentication
Unauthenticated users attempting to access the dashboard route (`/dashboard`) are redirected to the signup/login flow.
Pass: Unauthenticated request to `/dashboard` results in redirect to auth page (HTTP 302/307 or client-side redirect).
Fail: Dashboard content is visible to unauthenticated users.
Evidence: network call showing redirect response, screenshot of redirect destination.

### VAL-DASH-002: Artifact list displays all user artifacts
Authenticated user with one or more artifacts sees a list showing each artifact's `id`, public `url`, and `createdAt` timestamp.
Pass: All artifacts owned by the user are displayed with correct `id`, `url`, and `createdAt` values matching database records.
Fail: Artifacts are missing, fields are incorrect, or another user's artifacts are shown.
Evidence: screenshot of artifact list, comparison with `GET /v1/artifacts` API response and database records.

### VAL-DASH-003: Artifact list shows correct public URL format
Each artifact in the list displays its configured public artifact URL.
Pass: URLs follow the expected pattern and are clickable/copyable.
Fail: URLs are malformed, point to wrong origin, or are missing.
Evidence: screenshot of artifact list, URL inspection.

### VAL-DASH-004: Artifact list shows human-readable timestamps
The `createdAt` field for each artifact is displayed in a human-readable date/time format (not a raw Unix timestamp).
Pass: Dates are formatted readably (e.g., "Mar 19, 2026" or "2026-03-19 14:30").
Fail: Raw numbers displayed, or dates are missing.
Evidence: screenshot of artifact list with timestamps visible.

### VAL-DASH-005: Empty state – no artifacts
Authenticated user with zero artifacts sees a clear empty state message (e.g., "No artifacts yet") rather than an empty table, broken UI, or error.
Pass: Empty state message is displayed; no errors in console.
Fail: Blank screen, error message, or broken layout shown.
Evidence: screenshot of empty state, console-errors panel.

### VAL-DASH-006: Empty state includes guidance
The empty state includes a hint or link to documentation/curl example to help the user create their first artifact.
Pass: Guidance text or link is present in the empty state.
Fail: No guidance; user has no indication of how to proceed.
Evidence: screenshot of empty state content.

### VAL-DASH-007: API key regeneration from dashboard
Authenticated user clicks a "Regenerate API Key" button (or equivalent) on the dashboard. A new key is generated, displayed once, and the old key is invalidated.
Pass: New key is shown in the UI; old key returns `401` on subsequent API calls; new key works.
Fail: No new key shown, old key still works, or regeneration fails.
Evidence: screenshot of regeneration flow, curl tests with old and new keys, database `apiKeyHash` change.

### VAL-DASH-008: API key regeneration confirmation prompt
Before regenerating the API key, the dashboard shows a confirmation dialog or warning explaining that the old key will be permanently invalidated.
Pass: Confirmation prompt appears before regeneration proceeds.
Fail: Key is regenerated immediately without confirmation, risking accidental invalidation.
Evidence: screenshot of confirmation dialog.

### VAL-DASH-009: Plan status displays "free" for free-tier users
Dashboard shows the current plan status as "Free" (or equivalent) for users on the free tier.
Pass: Plan indicator reads "Free" or "free"; matches the `plan` field in the user's database record.
Fail: Plan is not displayed, or shows incorrect value.
Evidence: screenshot of plan status section, database record showing `plan: "free"`.

### VAL-DASH-010: Plan status displays "pro" for Pro users
Dashboard shows the current plan status as "Pro" (or equivalent) for users who have upgraded.
Pass: Plan indicator reads "Pro" or "pro"; matches `plan: "pro"` in database.
Fail: Plan is not displayed, shows "Free" for a Pro user, or vice versa.
Evidence: screenshot of plan status section, database record showing `plan: "pro"`.

### VAL-DASH-011: Upgrade prompt for free-tier users
Free-tier users see a prompt, link, or button to upgrade to Pro (leading to Stripe checkout or equivalent).
Pass: Upgrade CTA is visible for free-tier users.
Fail: No upgrade path visible on the dashboard for free-tier users.
Evidence: screenshot of upgrade prompt/link.

### VAL-DASH-012: No upgrade prompt for Pro users
Pro users do not see an upgrade prompt (since they are already on the highest plan).
Pass: No upgrade CTA visible for Pro users; plan status shows "Pro".
Fail: Upgrade prompt still shown to Pro users.
Evidence: screenshot of Pro user dashboard.

### VAL-DASH-013: Artifact list only shows user's own artifacts
The dashboard list endpoint (`GET /v1/artifacts`) and the dashboard UI only display artifacts owned by the authenticated user. Artifacts belonging to other users are never shown.
Pass: List contains only artifacts where `ownerId` matches the authenticated user's ID.
Fail: Artifacts from other users appear in the list.
Evidence: API response body inspection, database cross-reference of `ownerId` values.

### VAL-DASH-014: Deleted artifacts not shown in dashboard list
Artifacts that have been soft-deleted (`deletedAt` is set) do not appear in the dashboard artifact list.
Pass: Soft-deleted artifacts are excluded from the list.
Fail: Deleted artifacts still appear in the dashboard.
Evidence: API response after deleting an artifact, database record showing `deletedAt` set, screenshot of list.

### VAL-DASH-015: Expired artifacts handling in dashboard
Free-tier artifacts that have passed their expiry window (`expiresAt` < now) are either hidden from the list or visually marked as expired.
Pass: Expired artifacts are clearly distinguished or removed from the active list.
Fail: Expired artifacts shown as active with no indication of expiry.
Evidence: screenshot of dashboard with expired artifact, database record showing `expiresAt` in the past.

### VAL-DASH-016: Artifact count reflects free-tier quota
For free-tier users, the dashboard indicates how many active artifacts are in use relative to the limit (e.g., "2 of 3 artifacts used").
Pass: Quota usage is displayed and matches actual count of active (non-deleted, non-expired) artifacts.
Fail: No quota indicator, or count is incorrect.
Evidence: screenshot of quota display, comparison with database artifact count.

### VAL-DASH-017: Dashboard loads without console errors
The dashboard page loads completely without any JavaScript errors, unhandled promise rejections, or failed network requests (excluding expected 304s or optional analytics).
Pass: Console error panel is clean; all critical network requests succeed.
Fail: Console shows errors, or critical API calls fail.
Evidence: browser console-errors panel screenshot, network panel screenshot.

### VAL-DASH-018: Dashboard reflects real-time artifact changes
After creating or updating an artifact via the API (e.g., curl), the dashboard reflects the change without requiring a manual full page reload (Convex reactivity or polling).
Pass: New or updated artifact appears in the dashboard list automatically or after a brief delay.
Fail: Dashboard shows stale data until a hard refresh.
Evidence: screenshot sequence showing dashboard before and after API-driven artifact creation.

### VAL-DASH-019: Account email displayed on dashboard
The dashboard shows the authenticated user's email address, confirming the identity of the logged-in account.
Pass: User's email is visible on the dashboard.
Fail: No email shown, or wrong email displayed.
Evidence: screenshot of dashboard showing email, comparison with database record.

### VAL-DASH-020: Dashboard does not expose API key hash
The dashboard UI and its underlying API responses never expose the `apiKeyHash` value. Only a masked indicator (e.g., "Key set" or "••••••") is shown for the current key status.
Pass: No hash value visible in UI or network responses.
Fail: `apiKeyHash` or any partial hash is exposed in the UI or API response payload.
Evidence: network response body inspection, screenshot of key status area.
