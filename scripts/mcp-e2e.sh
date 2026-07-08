#!/usr/bin/env bash
# End-to-end smoke test for the MCP server.
#
# What it does:
#   1. Seeds a disposable MCP token via /admin/mcp/seed-test-token.
#   2. Runs an MCP initialize + tools/list + publish_page via curl.
#   3. Fetches the returned page URL and asserts it renders (HTTP 200 +
#      contains the seeded marker string).
#   4. Revokes the token via /oauth/revoke and asserts /mcp now 401s.
#
# Required env vars:
#   CONVEX_SITE_URL   — e.g. https://fast-horse-361.convex.site
#   ADMIN_SECRET      — the secret that gates /admin/* routes
#
# Run against a live Convex deployment:
#   CONVEX_SITE_URL=... ADMIN_SECRET=... bash scripts/mcp-e2e.sh
#
# Exits non-zero on any assertion failure so this is CI-friendly.

set -euo pipefail

if [[ -z "${CONVEX_SITE_URL:-}" ]]; then
  echo "CONVEX_SITE_URL env var is required" >&2
  exit 1
fi
if [[ -z "${ADMIN_SECRET:-}" ]]; then
  echo "ADMIN_SECRET env var is required" >&2
  exit 1
fi

MCP_URL="${CONVEX_SITE_URL%/}/mcp"
MARKER="MCP-SMOKE-$(date +%s)-$RANDOM"

say() { printf "\033[1;34m[mcp-e2e]\033[0m %s\n" "$*"; }
fail() { printf "\033[1;31m[mcp-e2e]\033[0m %s\n" "$*" >&2; exit 1; }

# ---------------------------------------------------------------------------
# 1. Seed a disposable token.
# ---------------------------------------------------------------------------
say "Seeding disposable test token at $CONVEX_SITE_URL/admin/mcp/seed-test-token"
SEED_RESPONSE=$(curl -fsS -X POST "$CONVEX_SITE_URL/admin/mcp/seed-test-token" \
  -H "Content-Type: application/json" \
  -H "X-Admin-Secret: $ADMIN_SECRET" \
  -d '{"email":"e2e@example.com","plan":"pro","client_name":"E2E Smoke Test"}')
TOKEN=$(printf '%s' "$SEED_RESPONSE" | jq -r '.access_token')
if [[ "$TOKEN" == "null" || -z "$TOKEN" ]]; then
  fail "No access_token in seed response: $SEED_RESPONSE"
fi
say "Got token starting with ${TOKEN:0:12}…"

# ---------------------------------------------------------------------------
# 2. initialize
# ---------------------------------------------------------------------------
say "POST /mcp — initialize"
INIT=$(curl -fsS -X POST "$MCP_URL" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize"}')
PROTO=$(printf '%s' "$INIT" | jq -r '.result.protocolVersion')
if [[ "$PROTO" != "2025-11-25" ]]; then
  fail "protocolVersion should be 2025-11-25, got $PROTO"
fi
say "Protocol version: $PROTO ✓"

# ---------------------------------------------------------------------------
# 3. tools/list
# ---------------------------------------------------------------------------
say "POST /mcp — tools/list"
TOOLS=$(curl -fsS -X POST "$MCP_URL" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list"}')
TOOL_COUNT=$(printf '%s' "$TOOLS" | jq '.result.tools | length')
# v0 shipped 5 tools; v0.1 added get_guide + publish_json_page; v0.2 added
# update_json_page. Assert we have AT LEAST the v0 surface so the script
# keeps working when we add tools in the future.
if [[ "$TOOL_COUNT" -lt 5 ]]; then
  fail "Expected at least 5 tools, got $TOOL_COUNT"
fi
say "Tools: $(printf '%s' "$TOOLS" | jq -r '.result.tools[].name' | tr '\n' ' ') ✓"

# ---------------------------------------------------------------------------
# 4. tools/call publish_page
# ---------------------------------------------------------------------------
say "POST /mcp — tools/call publish_page"
HTML="<!doctype html><html><body><h1>${MARKER}</h1></body></html>"
PUB_PAYLOAD=$(jq -n --arg html "$HTML" '{
  jsonrpc: "2.0",
  id: 3,
  method: "tools/call",
  params: { name: "publish_page", arguments: { html: $html, title: "E2E smoke" } }
}')
PUB=$(curl -fsS -X POST "$MCP_URL" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d "$PUB_PAYLOAD")
PAGE_URL=$(printf '%s' "$PUB" | jq -r '.result.structuredContent.url')
PAGE_ID=$(printf '%s' "$PUB" | jq -r '.result.structuredContent.pageId')
if [[ "$PAGE_URL" == "null" || -z "$PAGE_URL" ]]; then
  fail "publish_page returned no URL: $PUB"
fi
say "Published → $PAGE_URL (pageId=$PAGE_ID)"

# ---------------------------------------------------------------------------
# 5. Fetch the published page and check it renders.
# ---------------------------------------------------------------------------
say "GET $PAGE_URL — expecting 200 + marker in body"
PAGE_BODY=$(curl -fsS "$PAGE_URL")
if ! printf '%s' "$PAGE_BODY" | grep -q "$MARKER"; then
  fail "Published page did not contain marker '$MARKER'"
fi
say "Page renders with marker ✓"

# ---------------------------------------------------------------------------
# 6. Revoke and verify 401.
# ---------------------------------------------------------------------------
say "POST /oauth/revoke — revoking token"
curl -fsS -X POST "$CONVEX_SITE_URL/oauth/revoke" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "token=$TOKEN" >/dev/null

say "POST /mcp with revoked token — expecting 401"
STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$MCP_URL" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"jsonrpc":"2.0","id":99,"method":"ping"}')
if [[ "$STATUS" != "401" ]]; then
  fail "Expected 401 after revoke, got $STATUS"
fi
say "Revoked token correctly rejected ✓"

printf "\n\033[1;32m[mcp-e2e] All checks passed.\033[0m\n"
