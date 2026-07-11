# The Artifact — API Skill Reference

You have access to The Artifact's REST API. It lets you publish HTML pages,
upload images, host raw CSV files, store JSON datasets, and create multi-page
apps, all via simple HTTP calls. Every created resource gets a stable public
URL.

Base URL: `https://<your-deployment>.convex.site`

## Quick start

1. Call POST /v1/keys (no auth required by default) to get a permanent API key instantly:

  curl -X POST https://<your-deployment>.convex.site/v1/keys

   Response:
   {
     "workspaceId": "ws_abc123",
     "apiKey": "artifact_...",
     "claimUrl": "https://<your-app-origin>/claim?workspaceId=ws_abc123&token=...",
     "workspaceStatus": "active",
     "plan": "free"
   }

2. Use the returned apiKey as a Bearer token for all subsequent requests:

   Authorization: Bearer artifact_...

3. Optionally, a human can visit the claimUrl to sign in with GitHub and
   claim the workspace, unlocking apps and persistent ownership.

## Authentication

All endpoints (except POST /v1/keys and POST /v1/workspaces) require:

   Authorization: Bearer <api_key>

Keys are prefixed with "artifact_". Use GET /v1/whoami to verify your key
and GET /v1/usage to check current limits and quota.

## Capabilities

### 1. HTML Artifacts
Publish raw HTML and get a live public URL.

POST   /v1/artifacts         — Create (Content-Type: text/html or application/json)
PUT    /v1/artifacts/:id     — Update HTML (same URL)
GET    /v1/artifacts         — List your artifacts
DELETE /v1/artifacts/:id     — Soft-delete

Example:
  curl -X POST https://<your-deployment>.convex.site/v1/artifacts \
    -H "Authorization: Bearer $API_KEY" \
    -H "Content-Type: text/html" \
    -d '<html><body><h1>Hello</h1></body></html>'

Response: { "id": "abc123", "url": "https://<your-deployment>.convex.site/a/abc123" }

### 2. Images
Upload images and get stable public URLs to use in artifacts or apps.

POST   /v1/images            — Upload (Content-Type: image/png, image/jpeg, image/webp, image/gif, image/avif)
GET    /v1/images             — List your images
DELETE /v1/images/:id         — Delete

Example:
  curl -X POST https://<your-deployment>.convex.site/v1/images \
    -H "Authorization: Bearer $API_KEY" \
    -H "Content-Type: image/png" \
    --data-binary @./screenshot.png

Response: { "id": "img12345", "url": "https://<your-deployment>.convex.site/i/img12345", "contentType": "image/png", "size": 182734 }

### 3. CSV Files
Host raw spreadsheet-style data exactly as sent and fetch it from browser code.

POST   /v1/csv-files          — Create (Content-Type: text/csv)
GET    /v1/csv-files          — List your CSV files
PUT    /v1/csv-files/:id      — Replace CSV contents
DELETE /v1/csv-files/:id      — Soft-delete

Public read (no auth, CORS enabled):
  GET https://<your-deployment>.convex.site/c/:id

Example:
  curl -X POST https://<your-deployment>.convex.site/v1/csv-files \
    -H "Authorization: Bearer $API_KEY" \
    -H "Content-Type: text/csv" \
    -H "X-CSV-Title: Inventory Export" \
    --data-binary $'sku,stock\nA1,10\nB4,2\n'

Then fetch from your HTML: fetch("https://<your-deployment>.convex.site/c/abc12345").then((r) => r.text())

### CSV + HTML deployment checklist

If an HTML page depends on CSV at runtime, follow this exact order:

1. Upload the CSV first with POST /v1/csv-files.
2. Capture the returned public CSV URL (`/c/:id`).
3. Update the HTML so it fetches that hosted CSV URL, not a local file path like
   `./data.csv`, `../file.csv`, or an absolute filesystem path.
4. Upload the HTML artifact.
5. Open the returned artifact URL and verify the page actually renders data.

Important lessons from real deployments:

- A successful artifact upload (`201 Created`) does not guarantee runtime success.
  The HTML can still fail in the browser if it tries to fetch a missing relative
  file. Always verify the public page after upload.
- HTML artifacts are single hosted documents. They do not automatically bring
  along sibling files from your laptop. A reference like
  `fetch("./splitwise_transactions.csv")` will fail unless that URL also exists
  on The Artifact.
- If the page should "use the CSV", make that dependency explicit in code. For
  example, fetch the hosted CSV and either render charts/tables from it or show
  a visible runtime status line that proves the CSV was loaded successfully.
- Keep the entire deployment on the public environment. If you upload an HTML
  artifact to the production API, its runtime CSV or JSON fetches should also
  point at production-hosted URLs.
- Prefer a complete HTML document (`<html>`, `<head>`, `<body>`) and keep
  browser code fetch-friendly. Hosted pages run over `https:` rather than
  `file:`, so local-file assumptions should be removed or guarded carefully.
- Native CSV hosting is best for raw, flat spreadsheet data. If the page needs
  nested structured data or frequent programmatic updates, consider JSON
  datasets instead.

### 4. Datasets
Store JSON data that artifacts and apps can fetch at runtime via public URLs.

POST   /v1/datasets           — Create (Content-Type: application/json, body: { name, title?, data })
GET    /v1/datasets            — List your datasets
PUT    /v1/datasets/:name      — Update data (body: { title?, data })
DELETE /v1/datasets/:name      — Soft-delete

Public read (no auth, CORS enabled):
  GET https://<your-deployment>.convex.site/d/:workspaceId/:name.json

Example:
  curl -X POST https://<your-deployment>.convex.site/v1/datasets \
    -H "Authorization: Bearer $API_KEY" \
    -H "Content-Type: application/json" \
    -d '{ "name": "inventory", "data": [{ "sku": "A1", "stock": 10 }] }'

Then fetch from your HTML: fetch("https://<your-deployment>.convex.site/d/ws_abc123/inventory.json")

### 5. Multi-page Apps
Host routed applications with layouts, metadata, and 36 built-in shadcn/ui
components (Card, Table, Button, Tabs, Heading, etc.). Apps are defined by
a NextAppSpec JSON structure.

POST   /v1/apps               — Create app (Content-Type: application/json)
GET    /v1/apps                — List your apps
PUT    /v1/apps/:id            — Update app spec (same URL)
DELETE /v1/apps/:id            — Soft-delete

App URLs: https://<your-app-origin>/app/:id

### 6. JSON Render (structured input for artifacts)
Instead of raw HTML, POST a JSON spec to /v1/artifacts with Content-Type:
application/json. The spec uses a flat element tree with ID-based references:

{
  "root": "page",
  "meta": { "title": "My Page", "style": "body { margin: 0; }" },
  "elements": {
    "page": { "type": "div", "children": ["heading"] },
    "heading": { "type": "h1", "text": "Hello World" }
  }
}

Element fields: type (tag name), props (attributes), children (element IDs),
text (content). Security: script, iframe, object tags are blocked.

## AI Integration — Catalog Endpoints

Use these to generate valid specs programmatically:

GET /v1/catalog/prompt          — System prompt for single-page JSON Render specs
GET /v1/catalog/schema          — JSON Schema (add ?strict=true for structured output)
GET /v1/catalog/components      — Available component types

GET /v1/apps/catalog/prompt     — System prompt for multi-page NextAppSpec apps
GET /v1/apps/catalog/schema     — JSON Schema for NextAppSpec
GET /v1/apps/catalog/components — Available app component types (includes Slot layout primitive)

Workflow: fetch the prompt → use it as your LLM system message → generate a
spec → POST it to /v1/artifacts or /v1/apps.

## Introspection

GET /v1/whoami — Returns workspace ID, status, plan, and allowed operations
GET /v1/usage  — Returns current counts vs. limits (artifacts, images, CSV files, apps)

## Optional Headers

X-Artifact-Title: <name>     — Display name shown in the dashboard (POST/PUT artifacts)
X-CSV-Title: <name>          — Display name shown in the dashboard (POST/PUT csv files)
X-Client-Name: <name>        — Your agent/SDK name (analytics)
X-Client-Version: <version>  — Your agent/SDK version (analytics)
X-Run-Id: <id>               — Trace ID for debugging (analytics)

## Limits

Unclaimed workspaces:
- 3 active artifacts + apps total
- 3 active images
- 24-hour artifact expiry
- Workspace expires after 7 days if unclaimed

Claimed (free) workspaces:
- 3 active artifacts + apps total
- 24-hour artifact expiry
- No workspace expiry

Pro plan:
- Higher limits, no expiry

## Error Responses

All errors return JSON: { "error": "description" }

401 — Missing/invalid Authorization header
402 — Free tier limit reached (upgrade to Pro)
413 — Payload too large (max 5 MB)
415 — Unsupported Content-Type
429 — Rate limited (check Retry-After header)

## Typical Agent Workflow

1. POST /v1/keys → get a permanent API key
2. POST /v1/images → upload any images you need
3. POST /v1/csv-files or /v1/datasets → host runtime data when needed
4. POST /v1/artifacts (text/html or application/json) → publish a page
   OR POST /v1/apps → publish a multi-page app
5. PUT /v1/artifacts/:id, /v1/csv-files/:id, /v1/datasets/:name, or /v1/apps/:id → iterate on the content
6. GET /v1/usage → check remaining quota
