# Validation Contracts: Safety & Billing

## Area: Safety

### VAL-SAFE-001: Free-tier active artifact limit enforced at 3
A free-plan user with 3 active (non-deleted, non-expired) artifacts sends `POST /v1/artifacts` with a valid HTML payload. The system must reject the request and return a paywall response (HTTP 403 with a body indicating the free-tier limit has been reached and an upgrade path). The artifact must not be created, no storage object must be written, and no `artifact_created` event must be emitted.
Evidence: HTTP response status 403; response body contains plan limit messaging and upgrade URL; artifact count in database remains 3; no new storage object exists.

### VAL-SAFE-002: Paywall hit event emitted on quota block
When a free-plan user is blocked from creating an artifact due to the active artifact limit (VAL-SAFE-001), the system must emit a `paywall_hit` event with the user's ID and a timestamp. This event must be queryable in the `events` table.
Evidence: Query `events` table filtered by `type = "paywall_hit"` and the user's ID; exactly one new event exists with a timestamp within the request window; event `metadata` includes context indicating the quota trigger (e.g., `"reason": "artifact_limit"`).

### VAL-SAFE-003: Free-tier artifact expires after 24 hours
A free-plan user creates an artifact. After 24 hours elapse (simulated or real), a `GET /:id` request on the artifact origin returns HTTP 404. The artifact record's `expiresAt` field must be set to `createdAt + 86400000` (24h in ms). Before expiry, the same request returns HTTP 200.
Evidence: Artifact record has `expiresAt` set at creation time; GET request before `expiresAt` returns 200 with correct HTML; GET request at or after `expiresAt` returns 404; response body for 404 does not leak artifact content.

### VAL-SAFE-004: Expired artifact excluded from active count
A free-plan user has 3 artifacts, one of which has expired. The system must count only non-expired, non-deleted artifacts toward the free-tier limit. The user must be able to create a new artifact (bringing active count back to 3), and the request must succeed with HTTP 200/201.
Evidence: `POST /v1/artifacts` returns success; new artifact record exists; active artifact count query returns 3 (not 4).

### VAL-SAFE-005: Per-API-key rate limit returns 429 with Retry-After
A client sends requests to `POST /v1/artifacts` at a rate exceeding the per-key limit. After the threshold is crossed, subsequent requests must receive HTTP 429. The response must include a `Retry-After` header with a positive integer (seconds) or an HTTP-date. The request body must not be processed and no artifact must be created.
Evidence: HTTP 429 status on the throttled request; `Retry-After` header present and parseable; no artifact record created for the throttled request; no `artifact_created` event emitted.

### VAL-SAFE-006: Rate limit resets after cooldown period
After a client has been rate-limited (VAL-SAFE-005), waiting for the duration indicated by `Retry-After` and then retrying the request must succeed (HTTP 200/201) assuming all other preconditions are met (valid auth, within quota).
Evidence: Request after cooldown returns success; artifact is created; `Retry-After` header is absent from the successful response.

### VAL-SAFE-007: Per-IP throttle on unauthenticated public endpoints
An unauthenticated client sends excessive requests to `GET /:id` on the artifact origin from a single IP. After the threshold is crossed, the system must return HTTP 429. Legitimate traffic from other IPs must not be affected.
Evidence: HTTP 429 from the throttled IP; concurrent request from a different IP returns 200; `Retry-After` header present on 429 response.

### VAL-SAFE-008: HTML payload size limit enforced with 413
A client sends `POST /v1/artifacts` with a valid bearer token and `Content-Type: text/html` but a body that exceeds the maximum allowed payload size. The system must reject the request with HTTP 413 (Payload Too Large). No artifact or storage object must be created.
Evidence: HTTP 413 status; response body describes the size limit; artifact table has no new record; storage has no new object.

### VAL-SAFE-009: HTML payload at exactly the size limit is accepted
A client sends `POST /v1/artifacts` with a body whose size is exactly equal to the maximum allowed payload size. The system must accept the request and create the artifact normally.
Evidence: HTTP 200/201 status; artifact record created; storage object written; artifact is servable at its public URL.

### VAL-SAFE-010: Admin takedown hides artifact immediately
An admin invokes the takedown mutation for a specific artifact ID. Immediately after the mutation completes, a `GET /:id` request on the artifact origin must return HTTP 404. The artifact record must have a `deletedAt` timestamp set. The artifact must also be excluded from the owner's `GET /v1/artifacts` list response.
Evidence: Takedown mutation succeeds; `GET /:id` returns 404; artifact record `deletedAt` is populated; `GET /v1/artifacts` for the owner omits the taken-down artifact.

### VAL-SAFE-011: Taken-down artifact cannot be updated by owner
After an admin takedown (VAL-SAFE-010), the artifact owner sends `PUT /v1/artifacts/:id`. The system must reject the update. The artifact must remain hidden.
Evidence: `PUT` request returns an error status (403 or 404); artifact content and `deletedAt` remain unchanged; no `artifact_updated` event emitted.

### VAL-SAFE-012: Abuse report creates internal record
A caller submits an abuse report for an artifact (via the abuse-report contact path). The system must create an internal record or notification containing the reported artifact ID, the reporter's contact info or IP, the reason, and a timestamp.
Evidence: Internal abuse report record exists with correct artifact ID, reporter info, reason text, and timestamp; record is queryable by admin tooling.

### VAL-SAFE-013: Abuse report for non-existent artifact handled gracefully
A caller submits an abuse report referencing an artifact ID that does not exist. The system must not crash or expose internal errors. It should return a consistent response (success or a clear validation error) without creating a dangling record.
Evidence: HTTP response is not 5xx; if the system accepts the report, the record is flagged or noted as unresolvable; if the system rejects it, the response indicates the artifact was not found.

### VAL-SAFE-014: Request without Content-Type text/html is rejected
A client sends `POST /v1/artifacts` with a valid bearer token but `Content-Type: application/json` (or any non-HTML type). The system must reject the request with HTTP 415 (Unsupported Media Type) or a validation error. No artifact must be created.
Evidence: HTTP 415 or 400 status; response body describes the content type requirement; no artifact record created.

### VAL-SAFE-015: Artifact origin does not set app auth cookies
When serving an artifact via `GET /:id` on `artifact.my-site.io`, the response must not include `Set-Cookie` headers associated with the app or API session. No auth-related cookies from `my-site.io` or `api.my-site.io` must be readable by scripts running in the artifact context.
Evidence: Response headers contain no `Set-Cookie`; artifact origin is a distinct domain from app/API; browser cookie jar inspection confirms isolation.

---

## Area: Billing

### VAL-BILL-001: Checkout link generation returns valid LemonSqueezy URL
A free-plan authenticated user requests a checkout link (via dashboard action or API). The system must return a URL pointing to a valid LemonSqueezy checkout page. The URL must include the user's email or account identifier as a prefill parameter so LemonSqueezy can link the subscription back to the correct user.
Evidence: Returned URL matches `https://[store].lemonsqueezy.com/checkout/*` pattern; URL contains the user's email or customer ID as a query parameter; opening the URL in a browser loads a functional checkout page.

### VAL-BILL-002: Webhook with valid subscription_created upgrades user to Pro
The system receives a `POST` webhook from LemonSqueezy with event type `subscription_created`, a valid signature, and a payload containing the user's email or customer ID. The system must update the user's `plan` field from `"free"` to `"pro"` and store the `lemonSqueezyCustomerId`. A `plan_upgraded` event must be emitted.
Evidence: User record `plan` is `"pro"`; `lemonSqueezyCustomerId` is populated; `events` table contains a `plan_upgraded` event with the user's ID and timestamp; webhook endpoint returns HTTP 200.

### VAL-BILL-003: Webhook with subscription_updated (cancelled, not yet expired) keeps Pro
The system receives a webhook with event type `subscription_updated` where the status is `cancelled` but `ends_at` is in the future. The user's `plan` must remain `"pro"` until `ends_at`. The user must retain all Pro entitlements.
Evidence: User record `plan` is still `"pro"`; user can create artifacts beyond free-tier limit; artifacts do not have `expiresAt` set; webhook returns HTTP 200.

### VAL-BILL-004: Webhook with subscription_expired downgrades user to free
The system receives a webhook with event type `subscription_expired` (or `subscription_updated` with status `expired`). The user's `plan` must be updated to `"free"`. Free-tier quotas must apply to subsequent requests. Existing artifacts beyond the free-tier limit must begin their 24h expiry countdown (or be subject to the free-tier expiry policy).
Evidence: User record `plan` is `"free"`; new artifact creation is subject to the 3-artifact limit; existing artifacts gain `expiresAt` values; webhook returns HTTP 200.

### VAL-BILL-005: Webhook with invalid signature is rejected
The system receives a webhook request with an invalid or missing `X-Signature` (or equivalent LemonSqueezy signature header). The system must reject the request with HTTP 400 or 401. No user record must be modified. No events must be emitted.
Evidence: HTTP 400 or 401 status; user records unchanged; no new events in `events` table; response body does not leak internal details.

### VAL-BILL-006: Webhook replay is rejected
The system receives a webhook with a valid signature but an event ID that has already been processed. The system must not apply the state change a second time. The system should return HTTP 200 (idempotent acknowledgment) but must not duplicate the plan transition or emit a duplicate event.
Evidence: User record unchanged from first processing; no duplicate `plan_upgraded` or downgrade events; HTTP 200 returned.

### VAL-BILL-007: Pro user bypasses free-tier artifact expiry
A Pro-plan user creates an artifact. The artifact record must not have an `expiresAt` field set (or it must be null/undefined). After 24 hours, `GET /:id` on the artifact origin must still return HTTP 200 with the correct content.
Evidence: Artifact record `expiresAt` is null or absent; GET request after 24h+ returns 200; content matches original upload.

### VAL-BILL-008: Pro user has higher or unlimited active artifact limit
A Pro-plan user creates more than 3 active artifacts (e.g., 10). All creation requests must succeed. The system must not return a paywall response or block artifact creation at the free-tier limit. No `paywall_hit` events must be emitted.
Evidence: All `POST /v1/artifacts` requests return success (200/201); artifact count exceeds 3; no `paywall_hit` events in `events` table for this user during the test.

### VAL-BILL-009: Plan downgrade re-applies free-tier artifact limit
A user who was Pro (with >3 active artifacts) is downgraded to free (via VAL-BILL-004). The user must not be able to create new artifacts while their active count exceeds 3. Existing artifacts are not immediately deleted but become subject to expiry. Creating a new artifact returns the paywall response.
Evidence: `POST /v1/artifacts` after downgrade returns 403 paywall response; existing artifacts still accessible until their new `expiresAt`; active artifact count remains above 3 but no new creations allowed.

### VAL-BILL-010: Plan upgrade immediately removes free-tier restrictions
A free-plan user at their artifact limit (3 active artifacts with `expiresAt` set) upgrades to Pro (via VAL-BILL-002). Immediately after the plan change, the user must be able to create new artifacts. Existing artifacts should have their `expiresAt` cleared or extended.
Evidence: `POST /v1/artifacts` after upgrade returns success; existing artifact records have `expiresAt` cleared; no paywall response returned.

### VAL-BILL-011: Dashboard shows upgrade button for free-plan user
A free-plan user visits the dashboard. The page must display a visible upgrade/billing CTA (button or link) that initiates the checkout flow (VAL-BILL-001). The button must not be shown to Pro users.
Evidence: DOM contains an upgrade element (button, link, or card) when user plan is `"free"`; clicking it triggers checkout link generation; element is absent when user plan is `"pro"`.

### VAL-BILL-012: Dashboard shows billing portal link for Pro user
A Pro-plan user visits the dashboard. The page must display a link to the LemonSqueezy customer billing portal where they can manage their subscription. The link must not be shown to free-plan users.
Evidence: DOM contains a billing portal element when user plan is `"pro"`; link URL points to LemonSqueezy customer portal; element is absent when user plan is `"free"`.

### VAL-BILL-013: Checkout link not generated for already-Pro user
A Pro-plan user attempts to generate a checkout link. The system must either not offer the action or return an appropriate response indicating the user already has an active subscription. No duplicate subscription must be created.
Evidence: Checkout generation returns an error or redirect to billing portal; no new LemonSqueezy checkout session created for an already-subscribed user.

### VAL-BILL-014: Webhook with unknown event type is ignored safely
The system receives a webhook with a valid signature but an unrecognized event type (e.g., `order_created`). The system must return HTTP 200 (to prevent retries) but must not modify any user records or emit any events.
Evidence: HTTP 200 returned; no user records modified; no new events emitted; no errors logged at error level.

### VAL-BILL-015: Webhook with unmatched customer identity is handled gracefully
The system receives a valid webhook for a `subscription_created` event, but the email or customer ID does not match any existing user. The system must not crash. It should log a warning and return HTTP 200 (or a non-5xx status). No user record must be modified.
Evidence: HTTP 200 or 400 returned (not 5xx); no user record created or modified; warning-level log entry present; webhook does not block processing of subsequent events.
