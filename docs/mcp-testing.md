# Testing the MCP Server

Companion to `docs/MCP.md`. Two test surfaces:

1. **Automated** — Vitest unit + integration tests (fast, run in CI).
2. **Semi-automated smoke** — `scripts/mcp-e2e.sh` hits a live deployment
   end-to-end via curl. Use before shipping to production.
3. **Manual** — real Claude.ai / ChatGPT with a real browser. The only
   way to catch "does the connector UX actually work" regressions.

---

## 1. Automated (Vitest)

Already wired into the existing test project:

```bash
# Full MCP suite (transport + tools + OAuth adapter)
bunx vitest run convex/__tests__/mcp.test.ts \
                convex/__tests__/mcpOauth.test.ts \
                convex/__tests__/mcpTokenUtils.test.ts

# Watch mode while iterating
bunx vitest convex/__tests__/mcp
```

Covers: JSON-RPC dispatch, all five tools, bearer auth + audience binding,
OAuth metadata, RFC 7591 DCR, PKCE S256 happy + mismatch paths, code replay
rejection, workspace scoping, token revocation. ~70 tests, ~1.5s runtime.

**When these pass, protocol-level correctness is locked in.** They don't
validate that Claude.ai can actually connect — that's what the smoke test
and manual runs are for.

---

## 2. Smoke test against a live deployment

`scripts/mcp-e2e.sh` seeds a disposable token, runs
`initialize → tools/list → publish_page`, fetches the returned URL to
confirm it renders, and revokes the token to confirm 401. Takes ~5s.

### Prerequisites

- A deployed Convex instance (dev or preview is fine).
- `ADMIN_SECRET` set on that deployment (`bunx convex env set ADMIN_SECRET …`).
- `jq` installed locally.

### Against a local dev deployment

```bash
# Terminal 1 — run Convex against a dev deployment
bunx convex dev

# Terminal 2 — run the smoke test
CONVEX_SITE_URL="https://<your-dev>.convex.site" \
  ADMIN_SECRET="$(bunx convex env get ADMIN_SECRET)" \
  bash scripts/mcp-e2e.sh
```

### Against a Convex preview

```bash
bunx convex deploy --preview-name mcp-smoke
CONVEX_SITE_URL="https://<preview>.convex.site" \
  ADMIN_SECRET="..." \
  bash scripts/mcp-e2e.sh
```

### What the script asserts

| Step | Assertion |
|------|-----------|
| Seed | Admin endpoint returns a token starting with `mcp_tok_` |
| initialize | `result.protocolVersion === "2025-11-25"` |
| tools/list | 5 tools returned |
| publish_page | Returns a `structuredContent.url` |
| GET URL | Page HTML contains the smoke-test marker string |
| revoke | Subsequent `/mcp` call returns 401 |

Any failed assertion prints the offending response and exits non-zero.

### What the script does NOT cover

- The browser OAuth flow. The admin-seed endpoint bypasses it by design —
  the OAuth flow is covered by the Vitest `mcpOauth.test.ts` suite plus
  the manual checklist below.
- Exhaustive rate-limit timing. Focused Vitest coverage verifies DCR and token
  endpoint thresholds and `Retry-After` responses.

---

## 3. Manual acceptance checklist

Run this end-to-end once before merging to main, and again after the first
production deploy.

### A. Google sign-in

- [ ] `/auth` page shows "Continue with Google" button.
- [ ] Clicking it sends the user through Google OAuth and returns to the
      dashboard with a new row in the `users` table.
- [ ] Existing "Continue with GitHub" still works for regression.

### B. OAuth metadata discovery

- [ ] `curl https://<deployment>.convex.site/.well-known/oauth-protected-resource`
      returns `{resource, authorization_servers, ...}`.
- [ ] `curl https://<deployment>.convex.site/.well-known/oauth-authorization-server`
      returns `{issuer, authorization_endpoint, ...}`.
- [ ] `authorization_endpoint` points at the Next.js site, not the Convex
      site (this is load-bearing — Convex Auth cookies don't exist on
      the convex.site domain).

### C. Claude.ai custom connector

- [ ] In a fresh browser, sign in to Claude.ai.
- [ ] Settings → Connectors → Add custom connector.
- [ ] Paste `https://<deployment>.convex.site/mcp` as the URL.
- [ ] Claude redirects you to `/oauth/authorize` on The Artifact.
- [ ] If not signed in, you're bounced through `/auth` first.
- [ ] Consent screen shows workspace name (not just user email).
- [ ] Approve → redirected back to Claude → connector is active.
- [ ] In Claude chat, ask "Create a landing page for Acme Coffee using
      publish_page and return the URL."
- [ ] Claude invokes `publish_page`, returns a URL, URL renders in a
      new tab.
- [ ] `list_pages` shows the artifact.
- [ ] `update_page` replaces content; reloaded URL shows the update.
- [ ] `delete_page` — destructive hint triggers Claude's confirmation
      prompt. After delete, `get_page` returns "not found".

### D. Dashboard token management

- [ ] `/dashboard/connectors` shows the new token with "Active" chip.
- [ ] "Revoke" button → confirmation → Claude's next tool call fails
      with 401 (Claude should silently re-prompt).

### E. ChatGPT (Developer Mode)

- [ ] With a Business/Enterprise/Edu account + Developer Mode enabled,
      add the same URL as a custom app.
- [ ] OAuth flow completes.
- [ ] `publish_page` works from ChatGPT.

### F. Consent screen edge cases

- [ ] Unknown `client_id` → error page, no redirect.
- [ ] `redirect_uri` not registered for client → error page.
- [ ] `code_challenge_method` other than S256 → error page.
- [ ] Missing `resource` param → error page ("resource is missing").
- [ ] Deny button → redirects back with `error=access_denied`.

### G. Recovery

- [ ] Revoke all of a user's tokens; attempt to reconnect. The full
      OAuth flow should work again without cleanup.
- [ ] Delete the test user from the DB; reconnect flow auto-creates
      a fresh user (via Convex Auth) and a fresh workspace.

---

## Spawning a Claude CLI sub-agent (experimental)

For a true agentic E2E — i.e. the language model actually *uses* the tools
— wire the deployed MCP into the local `claude` CLI and script a prompt:

```bash
# One-time: add the MCP to your claude CLI config (pre-mint a token first
# via the smoke script or the admin endpoint).
claude mcp add --transport http \
  --header "Authorization: Bearer $TOKEN" \
  mysite-e2e \
  "$CONVEX_SITE_URL/mcp"

# Run a scripted agent turn.
claude --print \
  "Use publish_page to publish the HTML '<h1>Acme Coffee</h1>'. \
   Return ONLY the URL and nothing else." \
  | tee /tmp/mcp-e2e-out.txt

# Assert
grep -q 'https://.*/a/' /tmp/mcp-e2e-out.txt \
  && echo "agent loop ✓" || (echo "agent loop FAILED"; exit 1)
```

This is *not* in the smoke script because it requires the `claude` CLI,
anthropic API credits, and is slow (~15s). Useful for catching
"description wording confuses the model" regressions.
