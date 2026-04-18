# MCP Server Spec — my-site.io

**Status:** Draft — awaiting review before implementation.
**Branch:** `feat/mcp-server`
**Target:** v0 = Claude.ai custom connector, Google OAuth sign-in, 5 artifact tools.

---

## 1. TL;DR

Expose my-site.io's artifact API as a remote MCP server so non-technical users
can add it as a **custom connector** inside Claude.ai (and, with Developer Mode,
ChatGPT). The user signs in with Google; Claude stores an opaque bearer token;
`publish_page` returns a public URL that renders the HTML the model produced.

Ship-stop for v0: the user goes from "paste a URL into Claude Settings" to
"Claude generates a page and gives me a live link" in under 60 seconds, with no
API key, no CLI, no copy-paste of secrets.

---

## 2. Goals & Non-Goals

### In scope (v0)

- Remote MCP server at `https://<convex-site>/mcp`, Streamable HTTP transport,
  protocol version `2025-11-25`.
- OAuth 2.1 adapter endpoints we own, backed by Convex Auth + Google provider.
- 5 tools, all page-scoped (internally still artifacts): `publish_page`,
  `get_page`, `update_page`, `delete_page`, `list_pages`.
- End-to-end tested via a headless `claude` CLI sub-agent that connects to a
  deployed preview, runs a scripted task, and asserts the returned URL renders.
- Dashboard UX: a "Connect AI assistant" page that shows the MCP URL and
  copy-ready instructions for Claude and ChatGPT.

### Explicitly out of scope (v0)

- MCP tools for `apps`, `images`, `datasets`, `csvFiles` — v1.
- ChatGPT first-class support (we verify it works under Developer Mode, but
  don't build a dedicated UX until v1).
- `resources/` and `prompts/` capabilities — tools only for v0.
- GitHub OAuth parity for MCP flow (existing dashboard GitHub sign-in keeps
  working for the web UI; MCP flow is Google-first to simplify testing).
- Per-tool granular scopes / scope consent UI. v0 issues one `artifacts:rw`
  scope per token.
- Token refresh. v0 issues long-lived opaque tokens (90 days) with revocation
  from the dashboard. OAuth 2.1 refresh-token flow deferred to v1.

### Non-goals (intentional)

- Re-implementing Convex Auth as a general-purpose OAuth 2.1 IdP. The adapter
  only exposes the surface MCP clients need.
- Multi-tenant / organization tokens. Tokens bind to a single workspace.

---

## 3. User Journey (the thing we're shipping)

1. User visits `my-site.io`, signs in with Google. (Requires adding Google to
   `convex/auth.ts` — currently GitHub-only.)
2. Dashboard shows a new **"Connect to Claude"** card with the MCP URL:
   `https://<convex-site>/mcp`.
3. User opens Claude.ai → Settings → Connectors → Add custom connector → pastes
   the URL. Claude fetches `/.well-known/oauth-protected-resource`, discovers
   our auth server, kicks off OAuth.
4. Claude redirects the user's browser to
   `https://my-site.io/oauth/authorize?...`. Our page checks the Convex Auth
   session cookie:
   - **Signed in:** renders a consent screen ("Claude is requesting access to
     create/read/update artifacts in workspace X"), user clicks Approve, we
     redirect back with an authorization code.
   - **Not signed in:** bounce through Google OAuth first, then consent.
5. Claude exchanges the code at `/oauth/token`. We return an opaque bearer
   token (stored in `mcpTokens` table, hashed).
6. User asks Claude: *"Build me a landing page for my coffee shop and publish
   it."* Claude calls `publish_page` with the HTML. We return a URL. Claude
   shows the user the link. Done.

**Failure modes the UX must handle:**

- User isn't signed in when Claude redirects → Google sign-in then return.
- User has no workspace yet → auto-create one during the OAuth flow.
- User revokes the token from the dashboard → next MCP call 401s with a
  `WWW-Authenticate` pointing back at `/oauth/authorize` so Claude re-prompts.

---

## 4. Architecture Overview

```
┌────────────┐   MCP / Streamable HTTP   ┌─────────────────────┐
│ Claude.ai  │◄────────────────────────► │  convex/http.ts     │
│ connector  │     Bearer token           │  /mcp endpoint      │
└─────┬──────┘                            │  /oauth/*           │
      │ OAuth 2.1 redirect                │  /.well-known/*     │
      ▼                                   └──────────┬──────────┘
┌────────────────────────────┐                       │
│ my-site.io (Next.js)       │                       │
│ /oauth/authorize page      │                       │
│ reads Convex Auth cookie   │                       │
└──────────┬─────────────────┘                       │
           │                                         │
           ▼                                         ▼
       ┌────────────────────────────────────────────────┐
       │ Convex (convex/)                               │
       │  auth.ts  ── GitHub + Google                   │
       │  mcpTokens.ts  ── issue / revoke / validate    │
       │  mcp/server.ts ── JSON-RPC handler, tools      │
       │  artifacts.ts  ── existing, reused as-is       │
       └────────────────────────────────────────────────┘
```

**Key design choices:**

- **MCP endpoint lives inside `convex/http.ts`**, as a new Hono route group.
  Reuses existing rate-limiting, analytics, idempotency patterns.
- **OAuth adapter is ours, not Convex Auth's.** Convex Auth handles the
  *human* sign-in (Google/GitHub). Our adapter handles the *machine* auth
  (MCP client registration, token issuance, audience binding).
- **Tools delegate to existing mutations/queries.** `publish_page` calls
  the same internal Convex action that `POST /v1/artifacts` calls — no
  duplicate business logic.
- **Tokens are workspace-scoped bearer tokens**, stored hashed in a new
  `mcpTokens` table (mirrors `workspaceKeys` structure). We do NOT reuse the
  existing `apiKeyHash` on `users` — MCP tokens need different metadata
  (client_id, scopes, expiry, session linkage).

---

## 5. OAuth 2.1 Adapter Design

This is the meaty part. MCP clients expect RFC-compliant OAuth 2.1 with
specific discovery endpoints. Convex Auth doesn't publish these. We build a
thin adapter.

### 5.1 Endpoints we expose (all new, in `convex/http.ts`)

| Method | Path | Purpose |
|---|---|---|
| GET  | `/.well-known/oauth-protected-resource` | RFC 9728 — tells Claude where our auth server is |
| GET  | `/.well-known/oauth-authorization-server` | RFC 8414 — our auth server metadata |
| POST | `/oauth/register` | RFC 7591 Dynamic Client Registration |
| GET  | `/oauth/authorize` | Authorization endpoint (redirects to Next.js consent page) |
| POST | `/oauth/token` | Token endpoint — exchanges code for bearer token |
| POST | `/oauth/revoke` | RFC 7009 token revocation |
| POST | `/mcp` | MCP Streamable HTTP — JSON-RPC requests |
| GET  | `/mcp` | MCP Streamable HTTP — SSE stream for server notifications |

### 5.2 Protected-resource metadata (`/.well-known/oauth-protected-resource`)

```json
{
  "resource": "https://<convex-site>/mcp",
  "authorization_servers": ["https://<convex-site>"],
  "bearer_methods_supported": ["header"],
  "scopes_supported": ["artifacts:rw"],
  "resource_documentation": "https://my-site.io/docs/mcp"
}
```

### 5.3 Authorization-server metadata (`/.well-known/oauth-authorization-server`)

```json
{
  "issuer": "https://<convex-site>",
  "authorization_endpoint": "https://my-site.io/oauth/authorize",
  "token_endpoint": "https://<convex-site>/oauth/token",
  "registration_endpoint": "https://<convex-site>/oauth/register",
  "revocation_endpoint": "https://<convex-site>/oauth/revoke",
  "response_types_supported": ["code"],
  "grant_types_supported": ["authorization_code"],
  "code_challenge_methods_supported": ["S256"],
  "token_endpoint_auth_methods_supported": ["none", "client_secret_post"],
  "scopes_supported": ["artifacts:rw"]
}
```

Note: `authorization_endpoint` points at the **Next.js** site because we need
Convex Auth cookies + a human consent UI; the rest point at the Convex site.

### 5.4 Dynamic Client Registration (RFC 7591)

Claude.ai calls `POST /oauth/register` with:

```json
{
  "client_name": "Claude",
  "redirect_uris": ["https://claude.ai/oauth/callback"],
  "grant_types": ["authorization_code"],
  "response_types": ["code"],
  "token_endpoint_auth_method": "none"
}
```

We mint a `client_id` (random, stored in new `oauthClients` table), return:

```json
{
  "client_id": "mcp_client_7a3f...",
  "client_id_issued_at": 1745000000,
  "redirect_uris": ["https://claude.ai/oauth/callback"],
  "token_endpoint_auth_method": "none",
  "grant_types": ["authorization_code"]
}
```

Public client (no secret — PKCE required). We'll rate-limit this endpoint
aggressively to prevent abuse.

### 5.5 Authorization flow

1. Claude redirects user browser to:
   ```
   https://my-site.io/oauth/authorize
     ?response_type=code
     &client_id=mcp_client_7a3f...
     &redirect_uri=https://claude.ai/oauth/callback
     &code_challenge=<S256>
     &code_challenge_method=S256
     &scope=artifacts:rw
     &resource=https://<convex-site>/mcp        ← RFC 8707
     &state=<claude state>
   ```
2. Next.js page at `app/oauth/authorize/page.tsx`:
   - Reads Convex Auth session via the existing `auth()` helper.
   - If not signed in: redirect to `/signin?next=<current-url>`.
   - If signed in but user has no workspace: auto-create one (reuse
     `api.workspaces.ensureWorkspaceForUser`).
   - Render consent screen. On Approve: calls a Convex mutation
     `api.mcp.oauth.createAuthorizationCode` which stores the code (hashed),
     client_id, user_id, workspace_id, code_challenge, resource, and 10-minute
     expiry. Returns the plaintext code.
   - Redirect browser to `redirect_uri?code=<code>&state=<state>`.
3. Claude POSTs `/oauth/token`:
   ```
   grant_type=authorization_code
   &code=<code>
   &redirect_uri=https://claude.ai/oauth/callback
   &client_id=mcp_client_7a3f...
   &code_verifier=<verifier>
   &resource=https://<convex-site>/mcp
   ```
4. Token endpoint:
   - Validates code exists, not expired, matches client_id.
   - Validates PKCE: `SHA-256(code_verifier) == code_challenge`.
   - Validates `resource` matches what was in the auth request.
   - Deletes the code (one-time use).
   - Mints an opaque bearer token (32 bytes, base64url) and stores hashed in
     `mcpTokens` with: `userId`, `workspaceId`, `clientId`, `scopes`,
     `audience` (resource), `expiresAt = now + 90d`, `createdAt`.
   - Returns:
     ```json
     {
       "access_token": "mcp_tok_...",
       "token_type": "Bearer",
       "expires_in": 7776000,
       "scope": "artifacts:rw"
     }
     ```

### 5.6 MCP request authentication

Every `POST /mcp` request:
1. Read `Authorization: Bearer <token>` header.
2. Hash, look up in `mcpTokens` by `by_tokenHash` index.
3. If missing/expired/revoked: return `401` with header
   `WWW-Authenticate: Bearer resource_metadata="https://<convex-site>/.well-known/oauth-protected-resource"`.
4. Load `userId` + `workspaceId` from the token row; attach to request context.
5. Proceed to MCP dispatch.

**Security notes:**

- All tokens and codes stored as `SHA-256` hashes, never plaintext (mirror the
  existing `apiKeyHash` pattern from `_lib/apiKeyUtils.ts`).
- Audience binding: the token row stores the `audience` claim. If a future
  v1 adds more MCP endpoints with different audiences, we validate the token
  was minted for *this* endpoint — closes the RFC 8707 confused-deputy hole.
- Rate limits: `/oauth/register` at 10/hr per IP; `/oauth/token` at 30/min per
  IP. Reuse `rateLimitTables` infra already in schema.

---

## 6. MCP Tools — v0 Surface

All five tools match the existing REST API in `convex/http.ts`. Tool handlers
live in `convex/mcp/tools.ts` and call through to the same internal functions
the HTTP routes use.

### 6.1 `publish_page`

**Description (shown in Claude's tool picker):**
> Publish an HTML page to a public URL. Returns the URL. Free-tier pages
> expire after 24 hours; Pro plan pages are permanent.

**Input schema:**

```json
{
  "type": "object",
  "properties": {
    "html": {
      "type": "string",
      "description": "Full HTML document to publish. Max 2 MB.",
      "maxLength": 2097152
    },
    "title": {
      "type": "string",
      "description": "Optional human-readable title for the dashboard.",
      "maxLength": 200
    }
  },
  "required": ["html"]
}
```

**Output (MCP `content` block):**

```json
{
  "content": [
    {
      "type": "text",
      "text": "Published! URL: https://my-site.io/a/abc123\nExpires: 2026-04-19T12:00:00Z (free tier)"
    }
  ],
  "structuredContent": {
    "pageId": "abc123",
    "url": "https://my-site.io/a/abc123",
    "expiresAt": "2026-04-19T12:00:00Z"
  }
}
```

### 6.2 `get_page`

Input: `{ pageId: string }`
Output: `{ html, title, createdAt, url, viewCount }` in structuredContent;
text block shows first 500 chars of HTML.

### 6.3 `update_page`

Input: `{ pageId: string, html: string, title?: string }`
Output: `{ url, updatedAt }`. Returns error if the page doesn't belong to
the token's workspace.

### 6.4 `delete_page`

Input: `{ pageId: string }`
Output: confirmation text + `{ deleted: true, pageId }`.

**Consent:** Marked as `destructive` in MCP tool annotations so Claude prompts
user before invoking. (MCP 2025-11-25 supports `annotations.destructiveHint`.)

### 6.5 `list_pages`

Input: `{ limit?: number (default 20, max 100), cursor?: string }`
Output: structured list of `{ pageId, url, title, createdAt, expiresAt }`
plus `nextCursor`.

**Note on IDs:** the MCP surface uses `pageId` as the user-facing key name.
Internally it's the same string as `artifact.artifactId` — no translation
layer needed, just a rename at the schema boundary.

### 6.6 Capability declarations (MCP `initialize` response)

```json
{
  "protocolVersion": "2025-11-25",
  "capabilities": {
    "tools": { "listChanged": false }
  },
  "serverInfo": {
    "name": "my-site.io",
    "title": "my-site.io — publish HTML artifacts",
    "version": "0.1.0"
  },
  "instructions": "Use publish_page to publish HTML to a public URL. The user can view it in their dashboard at my-site.io."
}
```

---

## 7. File Layout

New files:

```
convex/
  mcp/
    server.ts        — Hono sub-router for /mcp, /.well-known/*, /oauth/*
    tools.ts         — tool registry + handlers
    oauth.ts         — OAuth adapter endpoints
    tokens.ts        — mcpTokens mutations/queries
    jsonRpc.ts       — minimal JSON-RPC 2.0 dispatcher
    session.ts       — MCP-Session-Id management
    _test/
      mcp.test.ts    — unit tests for JSON-RPC dispatch, tool schemas
      oauth.test.ts  — OAuth flow tests (convex-test)
  _lib/
    mcpTokenUtils.ts — token generation, hashing (mirrors apiKeyUtils.ts)

app/
  oauth/
    authorize/
      page.tsx       — consent screen, reads Convex Auth session
    callback/
      page.tsx       — optional: landing page if user arrives here by mistake
  settings/
    connectors/
      page.tsx       — "Connect to Claude" dashboard card

docs/
  MCP.md             — this file
  mcp-testing.md     — how to run the headless E2E harness

scripts/
  mcp-e2e.ts         — spawns `claude` CLI with MCP configured, runs task,
                       asserts URL renders. Used by CI.
```

Schema additions (`convex/schema.ts`):

```ts
mcpTokens: defineTable({
  tokenHash: v.string(),
  userId: v.id("users"),
  workspaceId: v.id("workspaces"),
  clientId: v.string(),
  scopes: v.array(v.string()),
  audience: v.string(),
  createdAt: v.number(),
  expiresAt: v.number(),
  revokedAt: v.optional(v.number()),
  lastUsedAt: v.optional(v.number()),
})
  .index("by_tokenHash", ["tokenHash"])
  .index("by_userId", ["userId"]),

oauthClients: defineTable({
  clientId: v.string(),
  clientName: v.string(),
  redirectUris: v.array(v.string()),
  createdAt: v.number(),
}).index("by_clientId", ["clientId"]),

oauthCodes: defineTable({
  codeHash: v.string(),
  clientId: v.string(),
  userId: v.id("users"),
  workspaceId: v.id("workspaces"),
  redirectUri: v.string(),
  codeChallenge: v.string(),
  codeChallengeMethod: v.literal("S256"),
  audience: v.string(),
  scopes: v.array(v.string()),
  expiresAt: v.number(),
}).index("by_codeHash", ["codeHash"]),
```

Event type additions (`eventTypeValidator`):
- `mcp_token_issued`
- `mcp_token_revoked`
- `mcp_tool_invoked`
- `mcp_oauth_client_registered`

---

## 8. Testing Strategy

### 8.1 Unit tests (Vitest, `convex` project)

- JSON-RPC dispatcher: valid request, unknown method, malformed JSON, batch.
- Tool schemas: each tool validates input, rejects bad input with proper
  JSON-RPC error code `-32602`.
- OAuth flow: full happy path, replay-attack on code, PKCE mismatch, wrong
  client_id, expired code, audience mismatch.
- Token validation: valid, expired, revoked, wrong audience.
- Rate limits: `/oauth/register` returns 429 after threshold.

### 8.2 Integration tests (Vitest, `convex` project)

Using `convex-test`:
- Full OAuth flow end-to-end: register → authorize → token → MCP call.
- `initialize` → `tools/list` → `tools/call publish_page` → verify artifact
  row created → `tools/call get_page` returns same content.

### 8.3 End-to-end harness (headless `claude` CLI)

Script: `scripts/mcp-e2e.ts`. Intended to run against a Convex preview
deployment.

```bash
# 1. Deploy preview
bunx convex deploy --preview-name mcp-e2e

# 2. Provision a test user + pre-authorized token (bypasses OAuth UI for CI)
bun run scripts/mcp-seed-test-user.ts
# Writes .e2e-token to disk.

# 3. Configure claude CLI to use our MCP
claude mcp add \
  --transport http \
  --header "Authorization: Bearer $(cat .e2e-token)" \
  mysite-e2e \
  https://<preview>.convex.site/mcp

# 4. Run the scripted agent
claude --print --permission-mode acceptEdits \
  "Create a landing page for 'Acme Coffee' using publish_page. \
   Return ONLY the URL, nothing else." \
  > .e2e-output.txt

# 5. Assert the URL in output renders (HTTP 200, contains 'Acme Coffee')
bun run scripts/mcp-e2e-assert.ts
```

**Why headless-with-pre-auth for CI:** the OAuth browser flow requires a real
human. For CI we skip the OAuth dance and mint a token directly via an admin
action. We still have a *manual* end-to-end test (documented in
`docs/mcp-testing.md`) where a real human adds the connector to Claude.ai.

### 8.4 Adversarial / second-opinion pass

Before merging, run the `codex:rescue` agent with the diff to challenge the
OAuth adapter specifically — auth bugs are the worst kind. Prompt seed:
*"Find ways to bypass PKCE, reuse codes, confused-deputy a token across
audiences, or escalate workspace scope in this OAuth implementation."*

### 8.5 Manual acceptance checklist (run before shipping)

- [ ] New user signs up via Google → appears in `users` table.
- [ ] Claude.ai connector add: URL paste → redirect → Google sign-in →
      consent → back to Claude with tools listed.
- [ ] `publish_page` in Claude chat returns a URL; URL renders.
- [ ] `list_pages` shows the just-created page.
- [ ] Dashboard "Connect to Claude" page shows active connection and a
      "Revoke" button; revoking causes next Claude tool call to 401.
- [ ] ChatGPT Developer Mode: same flow works.
- [ ] Free-tier user who hits the 3-artifact limit gets a clear error text
      back (not a raw 429).

---

## 9. Rollout Plan

### Phase 0 — spec approval (now)

- This doc. Sign-off on OAuth design (Option A) and v0 tool surface.

### Phase 1 — Convex Auth Google provider (~0.5 day)

- Add `Google` to `convex/auth.ts`.
- Set `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` in Convex env.
- Sign-in button on `/signin` page.
- Existing GitHub flow stays working.

### Phase 2 — MCP transport + tools (~2 days)

- `convex/mcp/server.ts`, `jsonRpc.ts`, `session.ts`.
- Five tool handlers in `tools.ts` delegating to existing artifact APIs.
- Unit + integration tests.
- **Gate:** `convex-test` harness proves a stubbed-auth request flows through
  `initialize` → `tools/call` → artifact row created.

### Phase 3 — OAuth adapter (~2 days)

- Well-known metadata endpoints.
- RFC 7591 DCR.
- Authorize + token endpoints.
- Next.js consent page.
- Full OAuth flow tests.
- **Gate:** Run the headless E2E harness against a preview deployment.

### Phase 4 — Dashboard UX + docs (~1 day)

- "Connect to Claude" dashboard card.
- Token list + revoke UI.
- `docs/mcp-testing.md` for manual QA.

### Phase 5 — Live validation (~0.5 day)

- Deploy to production.
- Actual add-to-Claude.ai test with the user's account.
- Actual ChatGPT Developer Mode test.
- Spawn `claude-code-guide` agent for one final spec re-check against the
  latest MCP docs (protocol ships updates frequently).

**Total estimate: ~6 days.**

---

## 10. Decisions (resolved)

All open questions resolved before implementation:

1. **Consent screen is workspace-centric.** Renders:
   *"Claude is requesting access to create, read, update, and delete
   artifacts in workspace **[workspace name]**."*
   Matches the existing `workspaceKeys` / `artifacts.workspaceId` model where
   the workspace is the unit of ownership. Honest about blast radius.

2. **No Claude free-tier warning in dashboard.** Users who hit the 1-connector
   limit will figure it out from Claude.ai's own error. Not our UX problem to
   solve.

3. **Token binds to a single workspace — `users.defaultWorkspaceId` at time of
   authorize.** No workspace switcher in v0. Matches the "one key = one
   workspace" model in `workspaceKeys`. V1 adds `?workspace=<id>` query param
   to `/oauth/authorize` for explicit selection when multi-workspace UX lands.

4. **User-facing tool names are page-centric, not artifact-centric.** Final
   names:
   - `publish_page` (was `create_artifact`)
   - `get_page` (was `get_artifact`)
   - `update_page` (was `update_artifact`)
   - `delete_page` (was `delete_artifact`)
   - `list_pages` (was `list_artifacts`)

   Internal IDs, table names, and URLs stay `artifact` — this is purely the
   MCP-exposed name. Update §6 tool schemas accordingly during implementation.

5. **Token lifetime: 90 days.** On expiry, MCP calls return 401 with
   `WWW-Authenticate` pointing at the authorize endpoint, so Claude silently
   re-prompts the user to reconnect. No refresh tokens in v0.

6. **Analytics: PostHog events only, no dashboard UI in v0.** Fire
   `mcp_token_issued`, `mcp_token_revoked`, `mcp_tool_invoked`,
   `mcp_oauth_client_registered`. Dashboard chart deferred to v1.

---

## 11. References

- [MCP Streamable HTTP Transport — 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)
- [MCP Authorization Spec](https://modelcontextprotocol.io/specification/draft/basic/authorization)
- [RFC 9728 — OAuth 2.0 Protected Resource Metadata](https://datatracker.ietf.org/doc/rfc9728/)
- [RFC 8414 — OAuth 2.0 Authorization Server Metadata](https://datatracker.ietf.org/doc/rfc8414/)
- [RFC 7591 — OAuth 2.0 Dynamic Client Registration](https://datatracker.ietf.org/doc/rfc7591/)
- [RFC 8707 — Resource Indicators for OAuth 2.0](https://datatracker.ietf.org/doc/rfc8707/)
- [Claude.ai — Get started with custom connectors](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)
- [Claude.ai — Build custom connectors via remote MCP](https://support.claude.com/en/articles/11503834-build-custom-connectors-via-remote-mcp-servers)
- [ChatGPT Developer Mode + MCP connectors](https://help.openai.com/en/articles/12584461-developer-mode-apps-and-full-mcp-connectors-in-chatgpt-beta)
- [Convex Auth — Google provider setup](https://labs.convex.dev/auth/config/oauth/google)
- [Claude Code MCP docs](https://code.claude.com/docs/en/mcp)
