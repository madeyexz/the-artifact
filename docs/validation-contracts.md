# Validation Contracts: Artifact API & Artifact Serving

> Historical artifact contracts. The current implementation serves public asset
> URLs from the Convex site URL by default and supports additional asset types.

## Area: Artifact API

### VAL-API-001: Create artifact with valid auth and HTML body returns 200 with id and url
A `POST /v1/artifacts` request with a valid `Authorization: Bearer <api-key>` header, `Content-Type: text/html; charset=utf-8`, and a well-formed HTML body returns HTTP 200. The JSON response body contains `id` (non-empty string) and `url` (valid HTTPS URL on the artifact origin).
Evidence: HTTP status code is 200; response body parses as JSON; `id` is a non-empty string; `url` matches the configured public artifact URL pattern.

### VAL-API-002: Create artifact without Authorization header returns 401
A `POST /v1/artifacts` request with no `Authorization` header returns HTTP 401 regardless of body content.
Evidence: HTTP status code is 401; response body indicates authentication required; no artifact record is created in the database.

### VAL-API-003: Create artifact with invalid API key returns 401
A `POST /v1/artifacts` request with `Authorization: Bearer invalid-key-value` returns HTTP 401.
Evidence: HTTP status code is 401; no artifact record is created.

### VAL-API-004: Create artifact with malformed Authorization header returns 401
A `POST /v1/artifacts` request with a malformed header (e.g., `Authorization: Basic <key>` or `Authorization: <key>` without Bearer prefix) returns HTTP 401.
Evidence: HTTP status code is 401.

### VAL-API-005: Create artifact with wrong Content-Type returns 415
A `POST /v1/artifacts` request with valid auth but `Content-Type: application/json` (or any non-`text/html` type) returns HTTP 415 Unsupported Media Type.
Evidence: HTTP status code is 415; no artifact record is created.

### VAL-API-006: Create artifact with missing Content-Type returns error
A `POST /v1/artifacts` request with valid auth but no `Content-Type` header returns an error (415 or 400).
Evidence: HTTP status code is 415 or 400; no artifact record is created.

### VAL-API-007: Create artifact exceeding size limit returns 413
A `POST /v1/artifacts` request with valid auth and correct content type but a body exceeding the maximum allowed HTML payload size returns HTTP 413 Payload Too Large.
Evidence: HTTP status code is 413; no artifact record is created; no storage object is written.

### VAL-API-008: Create artifact with empty body returns error
A `POST /v1/artifacts` request with valid auth, correct content type, but a zero-length body returns an error (400 Bad Request).
Evidence: HTTP status code is 400; no artifact record is created.

### VAL-API-009: Create artifact when free-tier quota is exceeded returns paywall response
A free-plan user who already has the maximum number of active artifacts (3) sends a `POST /v1/artifacts` request. The system returns a paywall/quota-exceeded response (HTTP 402 or 403 with a clear message).
Evidence: HTTP status code is 402 or 403; response body indicates quota exceeded; no new artifact is created.

### VAL-API-010: Create artifact emits artifact_created event
After a successful `POST /v1/artifacts`, an event record with `type: "artifact_created"` is written to the events table, referencing the correct `userId` and `artifactId`.
Evidence: Query events table for the matching `artifact_created` event; verify `userId` and `artifactId` match.

### VAL-API-011: Create artifact response contains correct JSON structure
A successful `POST /v1/artifacts` response has `Content-Type: application/json` and the body is `{ "id": "<string>", "url": "<string>" }` with no extraneous fields beyond what the contract specifies.
Evidence: Response `Content-Type` header is `application/json`; JSON schema validation passes; `id` and `url` are present and correctly typed.

### VAL-API-012: Create artifact stores HTML correctly in storage
After a successful `POST /v1/artifacts`, the HTML bytes stored via the storage layer are byte-identical to the uploaded body.
Evidence: Read the stored content via the storage ID on the artifact record; compare byte-for-byte against the original upload.

### VAL-API-013: Create artifact with special characters in HTML succeeds
A `POST /v1/artifacts` with valid auth and body containing Unicode characters, HTML entities, `<script>` tags, emoji, and null-like sequences returns HTTP 200 and stores the content faithfully.
Evidence: HTTP status code is 200; served content exactly matches the uploaded HTML including all special characters.

### VAL-API-014: Created artifact ID is opaque and follows expected format
The `id` returned by `POST /v1/artifacts` is an opaque short string (e.g., alphanumeric, consistent length) that does not leak internal database IDs.
Evidence: `id` matches expected format regex; `id` is not a raw Convex document `_id`.

### VAL-API-015: Update owned artifact returns success with updated flag
A `PUT /v1/artifacts/:id` request with valid auth, correct content type, and a body, targeting an artifact owned by the caller, returns HTTP 200. The response includes `{ "id": "<id>", "url": "<url>", "updated": true }`.
Evidence: HTTP status code is 200; response JSON contains `updated: true`; `id` matches the path parameter.

### VAL-API-016: Update artifact replaces stored HTML content
After a successful `PUT /v1/artifacts/:id`, the HTML served at the artifact's public URL reflects the new content, not the old content.
Evidence: Fetch the public URL; response body matches the new HTML; old HTML is no longer served.

### VAL-API-017: Update artifact by non-owner returns 403 or 404
A `PUT /v1/artifacts/:id` request with valid auth but targeting an artifact owned by a different user returns HTTP 403 Forbidden (or 404 to avoid leaking existence).
Evidence: HTTP status code is 403 or 404; artifact content is unchanged.

### VAL-API-018: Update non-existent artifact returns 404
A `PUT /v1/artifacts/:id` request with valid auth targeting an ID that does not exist returns HTTP 404.
Evidence: HTTP status code is 404.

### VAL-API-019: Update artifact without auth returns 401
A `PUT /v1/artifacts/:id` request without an `Authorization` header returns HTTP 401.
Evidence: HTTP status code is 401; artifact content is unchanged.

### VAL-API-020: Update artifact emits artifact_updated event
After a successful `PUT /v1/artifacts/:id`, an event with `type: "artifact_updated"` is written to the events table with the correct `userId` and `artifactId`.
Evidence: Query events table; matching event exists with correct fields.

### VAL-API-021: Update artifact updates the updatedAt timestamp
After a successful `PUT /v1/artifacts/:id`, the artifact record's `updatedAt` field is greater than its previous value.
Evidence: Compare `updatedAt` before and after the update; new value is strictly greater.

### VAL-API-022: List artifacts returns caller's artifacts only
A `GET /v1/artifacts` request with valid auth returns a JSON array containing only artifacts owned by the authenticated user, not artifacts owned by other users.
Evidence: Create artifacts under two different users; each user's list endpoint returns only their own artifacts; no cross-contamination.

### VAL-API-023: List artifacts returns empty array when user has no artifacts
A `GET /v1/artifacts` request from a user who has never created an artifact returns HTTP 200 with an empty JSON array `[]`.
Evidence: HTTP status code is 200; response body is `[]` or `{ "artifacts": [] }`.

### VAL-API-024: List artifacts excludes soft-deleted artifacts
A `GET /v1/artifacts` request does not include artifacts that the user has soft-deleted.
Evidence: Create an artifact, delete it, then list; the deleted artifact is absent from the response.

### VAL-API-025: List artifacts without auth returns 401
A `GET /v1/artifacts` request without an `Authorization` header returns HTTP 401.
Evidence: HTTP status code is 401.

### VAL-API-026: List artifacts response includes minimal metadata
Each artifact entry in the list response includes at minimum: `id`, `url`, `createdAt`, and `updatedAt`.
Evidence: JSON schema validation of each array element confirms required fields are present and correctly typed.

### VAL-API-027: Delete owned artifact returns success
A `DELETE /v1/artifacts/:id` request with valid auth targeting an artifact owned by the caller returns HTTP 200 (or 204).
Evidence: HTTP status code is 200 or 204.

### VAL-API-028: Delete artifact is a soft delete
After a successful `DELETE /v1/artifacts/:id`, the artifact record still exists in the database with a non-null `deletedAt` timestamp, rather than being physically removed.
Evidence: Query the artifacts table directly; the record exists with `deletedAt` set to a valid timestamp.

### VAL-API-029: Delete artifact by non-owner returns 403 or 404
A `DELETE /v1/artifacts/:id` request with valid auth targeting an artifact owned by a different user returns HTTP 403 or 404.
Evidence: HTTP status code is 403 or 404; artifact record is unchanged.

### VAL-API-030: Delete non-existent artifact returns 404
A `DELETE /v1/artifacts/:id` request targeting an ID that does not exist returns HTTP 404.
Evidence: HTTP status code is 404.

### VAL-API-031: Delete artifact without auth returns 401
A `DELETE /v1/artifacts/:id` request without an `Authorization` header returns HTTP 401.
Evidence: HTTP status code is 401; artifact record is unchanged.

### VAL-API-032: Delete artifact emits artifact_deleted event
After a successful `DELETE /v1/artifacts/:id`, an event with `type: "artifact_deleted"` is written to the events table.
Evidence: Query events table; matching event exists with correct `userId` and `artifactId`.

### VAL-API-033: Deleted artifact no longer serves publicly
After a successful `DELETE /v1/artifacts/:id`, fetching the artifact's public URL returns HTTP 404.
Evidence: GET request to public artifact URL returns 404 after deletion.

### VAL-API-034: Delete artifact frees quota slot for free-tier user
After a free-tier user with maximum active artifacts deletes one, a subsequent `POST /v1/artifacts` succeeds.
Evidence: Delete one artifact; create request succeeds with HTTP 200; new artifact record is created.

### VAL-API-035: API rejects requests with revoked/regenerated API key
After a user regenerates their API key, requests using the old key return HTTP 401.
Evidence: Capture old key; regenerate; send request with old key; HTTP status is 401.

### VAL-API-036: API returns proper error format for all error responses
All error responses (401, 403, 404, 413, 415, etc.) return JSON bodies with a consistent error structure (e.g., `{ "error": "<message>" }`).
Evidence: For each error status code, validate response is parseable JSON with an `error` field.

### VAL-API-037: Create artifact with Content-Type text/html without charset succeeds or is handled gracefully
A `POST /v1/artifacts` with `Content-Type: text/html` (no charset parameter) either succeeds (HTTP 200) or returns a clear error indicating charset is required.
Evidence: HTTP status code is 200 or a descriptive 4xx error; behavior is deterministic and documented.

### VAL-API-038: Concurrent updates to the same artifact are serialized correctly
Two simultaneous `PUT /v1/artifacts/:id` requests from the same owner result in the artifact containing the content from exactly one of the two requests, with no corruption or partial state.
Evidence: After concurrent updates, the served HTML exactly matches one of the two submitted payloads.

### VAL-API-039: API key in Authorization header is not logged or echoed in responses
The raw API key value does not appear in any response body, response header, or server log entry.
Evidence: Inspect all response headers and body for every endpoint; confirm no key material is present.

---

## Area: Artifact Serving

### VAL-SERVE-001: Serving existing active artifact returns 200 with correct HTML
A `GET /:id` request to the artifact origin for an existing, non-expired, non-deleted artifact returns HTTP 200 with the exact HTML content that was uploaded.
Evidence: HTTP status code is 200; response body is byte-identical to the last uploaded HTML for that artifact ID.

### VAL-SERVE-002: Serving artifact returns Content-Type text/html
A successful artifact serve response includes the header `Content-Type: text/html; charset=utf-8` (or `text/html` with appropriate charset).
Evidence: Response `Content-Type` header matches `text/html` with charset.

### VAL-SERVE-003: Missing artifact returns 404
A `GET /:id` request to the artifact origin with an ID that has never existed returns HTTP 404.
Evidence: HTTP status code is 404.

### VAL-SERVE-004: Expired artifact returns 404
A `GET /:id` request for an artifact whose `expiresAt` timestamp is in the past returns HTTP 404.
Evidence: Create artifact under free tier; wait for or simulate expiry; GET returns 404.

### VAL-SERVE-005: Soft-deleted artifact returns 404
A `GET /:id` request for an artifact with a non-null `deletedAt` field returns HTTP 404.
Evidence: Create and then soft-delete an artifact; GET request to public URL returns 404.

### VAL-SERVE-006: No auth cookies are set in artifact serving response
The response headers for `GET /:id` on the artifact origin contain no `Set-Cookie` headers and no cookies associated with the app or API origins.
Evidence: Inspect all response headers; no `Set-Cookie` header is present; no cookie-related headers exist.

### VAL-SERVE-007: No auth cookies are accepted or required for artifact serving
A `GET /:id` request to the artifact origin succeeds without any cookies or authorization headers. Sending cookies from the app/API origin does not change behavior.
Evidence: Request with no cookies returns same 200 response as request with irrelevant cookies; no auth state affects the response.

### VAL-SERVE-008: View count is incremented on successful serve
After a successful `GET /:id`, the artifact's `viewCount` in the database is incremented by 1 and `lastViewedAt` is updated.
Evidence: Record `viewCount` before request; make GET request; record `viewCount` after; difference is 1; `lastViewedAt` is updated.

### VAL-SERVE-009: View tracking does not block the response
The artifact HTML is returned before the view count write completes. View tracking is non-blocking (fire-and-forget or asynchronous).
Evidence: Response latency for artifact serving remains consistently low regardless of event-write latency; if event writes are artificially delayed, the HTML response time is unaffected.

### VAL-SERVE-010: View event is emitted on successful serve
After a successful `GET /:id`, an event with `type: "artifact_viewed"` is written to the events table.
Evidence: Query events table; matching `artifact_viewed` event exists with correct `artifactId`.

### VAL-SERVE-011: Artifact origin is isolated from app and API origins
The artifact serving response is isolated from app authentication state. Cookies set on the app origin are not sent to, set by, or readable from the artifact document.
Evidence: Confirm sandboxing and cookie isolation for the configured artifact URL; set a cookie on the app domain; verify it is not readable by the artifact document.

### VAL-SERVE-012: Content-Security-Policy header is present on artifact responses
Artifact serving responses include a `Content-Security-Policy` header that restricts the execution context of the served HTML (e.g., sandboxing, restricting frame-ancestors, or limiting script sources).
Evidence: Response includes `Content-Security-Policy` header; header value is non-empty and applies meaningful restrictions.

### VAL-SERVE-013: X-Frame-Options or frame-ancestors CSP is set
Artifact responses include either an `X-Frame-Options` header or a `Content-Security-Policy` directive with `frame-ancestors` to control embedding behavior.
Evidence: Inspect response headers for `X-Frame-Options` or `frame-ancestors` in CSP.

### VAL-SERVE-014: X-Content-Type-Options nosniff is set
Artifact serving responses include `X-Content-Type-Options: nosniff` to prevent MIME-type sniffing.
Evidence: Response includes header `X-Content-Type-Options: nosniff`.

### VAL-SERVE-015: Artifact with special characters serves correctly
An artifact containing Unicode, emoji, `<script>` tags, and HTML entities serves byte-identically to what was uploaded.
Evidence: Upload HTML with diverse character sets; fetch the public URL; compare response body byte-for-byte with uploaded content.

### VAL-SERVE-016: Artifact serving does not leak internal IDs or metadata
The response headers and body of a `GET /:id` request do not contain internal Convex document IDs, storage IDs, owner user IDs, or other internal metadata.
Evidence: Inspect all response headers and body; no internal identifiers (e.g., Convex `_id`, `storageId`, `ownerId`) are present.

### VAL-SERVE-017: 404 responses do not leak artifact existence information
A 404 response for a deleted artifact is indistinguishable from a 404 for a never-existed ID. The response body and headers do not reveal whether the artifact previously existed, was expired, or was deleted.
Evidence: Compare 404 responses for a deleted artifact, an expired artifact, and a never-existed ID; response bodies and status codes are identical.

### VAL-SERVE-018: Admin-taken-down artifact returns 404
An artifact that has been taken down by an administrator via the takedown flow returns HTTP 404 on the public serving endpoint.
Evidence: Apply admin takedown to an active artifact; GET request returns 404.

### VAL-SERVE-019: Updated artifact serves new content immediately
After a successful `PUT /v1/artifacts/:id`, a subsequent `GET /:id` on the artifact origin returns the new HTML, not the old content.
Evidence: Upload initial HTML; update via PUT; fetch public URL; response body matches the updated HTML.

### VAL-SERVE-020: Per-IP rate limiting on artifact serving endpoint
The artifact serving endpoint enforces a per-IP request throttle. Exceeding the threshold returns HTTP 429 Too Many Requests.
Evidence: Send requests exceeding the configured per-IP rate limit; responses transition from 200 to 429.
