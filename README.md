# The Artifact

One-request hosting for agents, apps, images, CSV files, and datasets.

`the-artifact` is an API-first hosting service for agents, automations, and CI workflows. Send raw HTML, upload an image, host a raw CSV file, publish a routed app spec, or store a reusable JSON dataset in one request, get back a live public URL, and start with a no-login API key on your own deployment.

## Get started with your coding agent

Give this prompt to Codex or Claude Code. It tells the agent how to choose the
smallest useful deployment, create your API key, install the publishing skill,
and publish the first page:

```text
Set up this repo for the smallest useful self-hosted artifact API.
Repo: https://github.com/madeyexz/the-artifact

First choose the deployment shape:
- Convex-only is enough for REST publishing: /v1/keys, /v1/artifacts, /a/:id, images, CSV files, and datasets.
- Add Vercel only if I need the Next.js landing page, docs, dashboard, auth/claim flows, MCP consent, or /app/:id SSR apps.

Steps:
1. Install dependencies with bun install.
2. Create or select a Convex deployment with bunx convex dev.
3. Deploy Convex functions with bunx convex deploy.
4. Set Convex env:
   bunx convex env set CONVEX_SITE_URL https://<your-deployment>.convex.site
   bunx convex env set SITE_URL https://<your-app-domain-or-localhost>
5. If using Vercel, deploy the Next.js app and set:
   NEXT_PUBLIC_CONVEX_URL=https://<your-deployment>.convex.cloud
   NEXT_PUBLIC_CONVEX_SITE_URL=https://<your-deployment>.convex.site
   NEXT_PUBLIC_APP_URL=https://<your-app-domain>
6. Create a no-login API key:
   curl -X POST https://<your-deployment>.convex.site/v1/keys -H "Content-Type: application/json" -d '{"name":"Personal workspace"}'
7. Install the publishing skill:
   npx skills add madeyexz/the-artifact --skill publish
8. Configure the skill:
   export ARTIFACT_API_BASE=https://<your-deployment>.convex.site
   export ARTIFACT_API_KEY=artifact_...
9. Publish a complete HTML file with:
   python3 scripts/publish_html.py page.html --title "My Page"
```

Prefer to set it up yourself? Continue to the [manual quick start](#quick-start).

## License

`the-artifact` is open source under the [Apache License 2.0](./LICENSE).
Contributions are welcome under the same license; see [CONTRIBUTING.md](./CONTRIBUTING.md).

## Features

- **Artifact hosting**: `POST /v1/artifacts` with raw HTML or JSON spec, get a public URL back instantly
- **Image hosting**: `POST /v1/images` with a PNG, JPEG, WebP, GIF, or AVIF file, get a stable public image URL back instantly
- **Raw CSV hosting** (new): `POST /v1/csv-files` with `text/csv`, get a stable public CSV URL back instantly
- **Multi-page app hosting** (new): `POST /v1/apps` with a NextAppSpec (routes, layouts, metadata), served via SSR with 36 shadcn/ui components
- **Workspace dataset hosting** (new): `POST /v1/datasets` with a JSON object or array, get a stable public `.json` URL back instantly
- **Asset-first app composition**: upload images once, then reuse those returned `/i/:id` URLs inside artifacts and hosted apps
- **Spreadsheet-friendly composition**: host raw CSV once, then fetch the returned `/c/:id` URLs from hosted apps and HTML artifacts
- **Data-first app composition**: create workspace datasets once, then fetch those returned `/d/:workspaceId/:name.json` URLs from hosted apps and HTML artifacts
- **AI integration**: `GET /v1/catalog/*` covers single-page artifact specs, and `GET /v1/apps/catalog/*` covers multi-page `NextAppSpec` generation for LLMs
- **MCP server**: `POST /mcp` exposes 5 page tools (`publish_page`, `get_page`, `update_page`, `delete_page`, `list_pages`) as a remote MCP connector for Claude.ai and ChatGPT, with OAuth 2.1 sign-in (Google/GitHub). See `docs/MCP.md`.
- No-login API key generation, optional GitHub + Google OAuth, and REST CRUD for artifacts, apps, images, CSV files, and datasets
- safety controls: payload limits, per-key and per-IP rate limiting, sandboxed headers, soft delete, abuse reporting
- Stripe billing (free/pro), PostHog analytics
- 450 tests with Vitest + TypeScript + Next build checks

## Stack

- Next.js 15 / React 19
- Convex for data, storage, auth, and HTTP actions
- Hono for REST routing on the Convex site URL
- `@json-render/core` + `@json-render/react` + `@json-render/next` + `@json-render/shadcn` for multi-page app rendering
- Stripe via `@convex-dev/stripe`
- PostHog via `posthog-node`
- Tailwind CSS
- Vitest + Testing Library

## Product behavior

### Keys and dashboard

- `POST /v1/keys` creates an active free workspace key without signup. This is the self-hosted first mile.
- `POST /v1/workspaces` creates an unclaimed sandbox workspace with a claim URL for agent bootstrap flows.
- Signed-in users can still manage account-backed workspace keys from the dashboard.
- The dashboard shows current plan, artifact list, copyable URLs, and Stripe billing actions when signed in.

### Artifacts (single-page HTML)

- `POST /v1/artifacts` creates an artifact from `text/html` or `application/json` (JSON render spec).
- `PUT /v1/artifacts/:id` updates an existing artifact without changing its public URL.
- `GET /v1/artifacts` lists the caller's active artifacts.
- `DELETE /v1/artifacts/:id` soft-deletes an artifact.
- `GET /a/:id` serves the uploaded HTML with sandbox/security headers.

### Images (uploaded assets)

- `POST /v1/images` uploads a binary image and returns a stable public image URL.
- `GET /v1/images` lists the caller's uploaded images and metadata.
- `DELETE /v1/images/:id` deletes an uploaded image you own.
- `GET /i/:id` serves the stored image bytes with the original content type.
- Uploaded image URLs can be reused inside artifact HTML and app `Image` components.

### CSV Files (raw text/csv assets)

- `POST /v1/csv-files` stores raw CSV text exactly as sent and returns a stable public CSV URL.
- `GET /v1/csv-files` lists the caller's active CSV files and their public URLs.
- `PUT /v1/csv-files/:id` replaces an existing CSV file without changing its public URL.
- `DELETE /v1/csv-files/:id` soft-deletes a CSV file.
- `GET /c/:id` serves the stored file as `text/csv` with permissive CORS headers.
- CSV files are ideal when browser code or spreadsheet tooling expects flat table text rather than JSON.

### Datasets (workspace JSON assets)

- `POST /v1/datasets` creates a reusable workspace dataset from a JSON object or array.
- `PUT /v1/datasets/:name` replaces an existing dataset without changing its public URL.
- `GET /v1/datasets` lists the caller's active datasets and their public URLs.
- `DELETE /v1/datasets/:name` soft-deletes a dataset.
- `GET /d/:workspaceId/:name.json` serves the stored dataset as public JSON.
- Dataset names are URL-safe workspace keys intended for app and artifact fetches.

### Apps (multi-page, SSR)

- `POST /v1/apps` creates a multi-page app from a NextAppSpec (routes, layouts, metadata). Rendered server-side on Vercel with 36 shadcn/ui components.
- `PUT /v1/apps/:id` updates an app's spec.
- `GET /v1/apps` lists the caller's active apps with route info.
- `DELETE /v1/apps/:id` soft-deletes an app.
- Apps served at `/app/:id` with per-route SSR and metadata.
- Apps can define per-app shadcn-style `theme` tokens and reference uploaded image URLs directly.
- Apps can fetch workspace dataset URLs directly for live content and table-like data.
- Apps and artifacts can also fetch raw CSV files and parse them client-side when a flat tabular format is preferable.

### AI catalog endpoints

- `GET /v1/catalog/prompt` returns an AI system prompt describing available components and spec format.
- `GET /v1/catalog/schema` returns a JSON Schema for structured output APIs (`?strict=true` for OpenAI/Anthropic).
- `GET /v1/catalog/components` lists all available component types.
- `GET /v1/apps/catalog/prompt` returns an AI system prompt for generating multi-page `NextAppSpec` apps.
- `GET /v1/apps/catalog/schema` returns a JSON Schema for `NextAppSpec` structured output.
- `GET /v1/apps/catalog/components` lists app component types, including the built-in `Slot` layout primitive.

### Plans and billing

- **Free**: up to 3 active artifacts, 24-hour expiry, lower API rate limits.
- **Pro**: higher API limits and no automatic artifact expiry.
- Free users upgrade through Stripe Checkout from the dashboard.
- Pro users open Stripe's billing portal from the dashboard.
- Stripe webhooks at `/stripe/webhook` keep plan state in sync.

## Quick start

### Deployment shape

For the smallest self-hosted setup, Convex alone is enough: it serves the REST
API, no-login key creation, public artifact URLs, images, CSV files, and
datasets. Add Vercel only when you want the Next.js landing page, docs,
dashboard, auth/claim flows, MCP consent, or `/app/:id` SSR apps.

### Prerequisites

- [Bun](https://bun.sh)
- a Convex project/deployment
- OAuth credentials, only if you want sign-in and account-backed dashboards
- a Stripe account with a recurring Pro price, only if you want paid plans
- a PostHog project/API key if you want analytics enabled

### 1. Install dependencies

```bash
bun install
```

### 2. Configure Next.js env (`.env.local`)

Copy the example file:

```bash
cp .env.example .env.local
```

At minimum:

```bash
NEXT_PUBLIC_CONVEX_URL=https://<your-deployment>.convex.cloud
NEXT_PUBLIC_CONVEX_SITE_URL=https://<your-deployment>.convex.site
```

Notes:

- `NEXT_PUBLIC_CONVEX_URL` is used by the React client.
- `NEXT_PUBLIC_CONVEX_SITE_URL` is used by the browser to call your Convex HTTP API.

### 3. Configure Convex env vars

Set these on your Convex deployment:

```bash
bunx convex env set CONVEX_SITE_URL https://<your-deployment>.convex.site
bunx convex env set SITE_URL http://localhost:3001
bunx convex env set ANONYMOUS_KEY_CREATION_ENABLED true
```

Optional OAuth sign-in:

```bash
bunx convex env set AUTH_GITHUB_ID <github-oauth-client-id>
bunx convex env set AUTH_GITHUB_SECRET <github-oauth-client-secret>
bunx convex env set AUTH_GOOGLE_ID <google-oauth-client-id>
bunx convex env set AUTH_GOOGLE_SECRET <google-oauth-client-secret>
```

Optional paid-plan billing:

```bash
bunx convex env set STRIPE_SECRET_KEY <stripe-secret-key>
bunx convex env set STRIPE_WEBHOOK_SECRET <stripe-webhook-secret>
bunx convex env set STRIPE_PRO_PRICE_ID <stripe-recurring-price-id>
```

Optional analytics and admin tooling:

```bash
bunx convex env set POSTHOG_API_KEY phc_...
bunx convex env set RESEND_FROM_EMAIL "The Artifact <noreply@example.com>"
bunx convex env set ADMIN_SECRET <secret-for-admin-routes>
```

What these are for:

- `CONVEX_SITE_URL`: canonical base URL for returned artifact links and server-side HTTP responses
- `SITE_URL`: app origin used for frontend redirects and Convex Auth OAuth callbacks
- `ANONYMOUS_KEY_CREATION_ENABLED`: set to `false` to disable no-login permanent key creation at `POST /v1/keys`
- `AUTH_GITHUB_ID`: GitHub OAuth app client ID
- `AUTH_GITHUB_SECRET`: GitHub OAuth app client secret
- `AUTH_GOOGLE_ID`: Google OAuth 2.0 client ID (Cloud Console → APIs & Services → Credentials). Authorized redirect URI: `https://<deployment>.convex.site/api/auth/callback/google`
- `AUTH_GOOGLE_SECRET`: Google OAuth 2.0 client secret
- `STRIPE_SECRET_KEY`: optional Stripe API access for Checkout + billing portal
- `STRIPE_WEBHOOK_SECRET`: optional webhook signing secret for `/stripe/webhook`
- `STRIPE_PRO_PRICE_ID`: optional recurring Stripe price for the Pro subscription
- `POSTHOG_API_KEY`: enables server-side analytics forwarding; if omitted, analytics becomes a no-op
- `RESEND_FROM_EMAIL`: optional verified sender for transactional emails when `RESEND_API_KEY` is set
- `ADMIN_SECRET`: protects `/admin/takedown/:id` and `/admin/abuse-report`

### 4. Start Convex

For first-time setup, run Convex interactively to select or create a deployment:

```bash
bunx convex dev
```

Keep it running while developing Convex functions.

### 5. Start the app

```bash
bun dev
```

The app runs on `http://localhost:3001`.

Open the app and click **Generate API key**, or generate one directly:

```bash
curl -X POST https://<your-deployment>.convex.site/v1/keys \
  -H "Content-Type: application/json" \
  -d '{"name":"Personal workspace"}'
```

Then publish:

```bash
curl -X POST https://<your-deployment>.convex.site/v1/artifacts \
  -H "Authorization: Bearer <api-key>" \
  -H "Content-Type: text/html" \
  -d '<html><body><h1>Hello from The Artifact</h1></body></html>'
```

The response includes a public `/a/:id` URL.

For a full self-hosting walkthrough, including OAuth, optional Stripe, PostHog, and
deployment notes, see [docs/self-hosting.md](./docs/self-hosting.md).

## Stripe billing setup

This repo uses Stripe only for the optional Pro plan flow. You can skip this
section for a free-only local or self-hosted instance; publishing still works,
and dashboard billing actions will explain that billing is not configured.

1. Create a recurring monthly price in Stripe and copy its `price_...` id into `STRIPE_PRO_PRICE_ID`.
2. Make sure `NEXT_PUBLIC_APP_URL` matches your local or deployed app origin.
3. Point Stripe webhooks at:

   ```text
   https://<your-deployment>.convex.site/stripe/webhook
   ```

4. Subscribe to at least these Stripe events:

   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`

5. Copy the webhook signing secret into `STRIPE_WEBHOOK_SECRET`.

For local Stripe testing, you can use the Stripe CLI and forward events to your Convex site URL.

## Installable agent skill

The repo includes a portable Agent Skill for publishing complete HTML pages
through your deployed The Artifact API:

```bash
npx skills add madeyexz/the-artifact --skill publish
```

The skill installs `skills/publish`, which includes a deterministic
`scripts/publish_html.py` helper. It does not embed a private API key; set
`ARTIFACT_API_BASE=https://<your-deployment>.convex.site` and either set
`ARTIFACT_API_KEY=artifact_...` or let the script create a no-login key with
`--create-key`.

## Example API request

```bash
curl -X POST https://<your-deployment>.convex.site/v1/artifacts \
  -H "Authorization: Bearer your_artifact_api_key" \
  -H "Content-Type: text/html" \
  -d '<html><body><h1>Hello from my agent!</h1></body></html>'
```

Successful responses return JSON like:

```json
{
  "id": "abc12345",
  "url": "https://<your-deployment>.convex.site/a/abc12345"
}
```

Upload an image first, then use it inside an app:

```bash
curl -X POST https://<your-deployment>.convex.site/v1/images \
  -H "Authorization: Bearer your_artifact_api_key" \
  -H "Content-Type: image/png" \
  --data-binary @./hero.png
```

Successful image uploads return JSON like:

```json
{
  "id": "img12345",
  "url": "https://<your-deployment>.convex.site/i/img12345",
  "contentType": "image/png",
  "size": 182734
}
```

Host a raw CSV file and fetch it from HTML:

```bash
curl -X POST https://<your-deployment>.convex.site/v1/csv-files \
  -H "Authorization: Bearer your_artifact_api_key" \
  -H "Content-Type: text/csv" \
  -H "X-CSV-Title: Inventory Export" \
  --data-binary $'sku,stock\nstarter,12\npro,4\n'
```

```html
<script>
async function main() {
  const csv = await fetch("https://<your-deployment>.convex.site/c/abc12345").then((r) => r.text());
  console.log(csv);
}
main();
</script>
```

Create a reusable dataset for hosted apps and artifacts:

```bash
curl -X POST https://<your-deployment>.convex.site/v1/datasets \
  -H "Authorization: Bearer your_artifact_api_key" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "inventory",
    "title": "Inventory",
    "data": {
      "rows": [
        { "sku": "starter", "stock": 12 },
        { "sku": "pro", "stock": 4 }
      ]
    }
  }'
```

Successful dataset writes return JSON like:

```json
{
  "id": "dat12345",
  "name": "inventory",
  "url": "https://<your-deployment>.convex.site/d/ws_123/inventory.json",
  "created": true
}
```

That dataset URL can then be fetched from a hosted app or a raw HTML artifact:

```js
const data = await fetch("https://<your-deployment>.convex.site/d/ws_123/inventory.json").then((r) => r.json());
```

Publish a routed app that references those hosted image URLs:

```bash
curl -X POST https://<your-deployment>.convex.site/v1/apps \
  -H "Authorization: Bearer your_artifact_api_key" \
  -H "Content-Type: application/json" \
  -d '{
    "theme": {
      "colors": {
        "background": "#05070b",
        "foreground": "#f5f7fb",
        "card": "#0d1420",
        "cardForeground": "#f5f7fb",
        "primary": "#66d9ff",
        "primaryForeground": "#041017",
        "muted": "#101826",
        "mutedForeground": "#9bb0c8",
        "border": "#22304a",
        "ring": "#66d9ff"
      }
    },
    "routes": {
      "/": {
        "page": {
          "root": "hero",
          "elements": {
            "hero": {
              "type": "Card",
              "props": { "maxWidth": "full" },
              "children": ["title", "body", "image"]
            },
            "title": {
              "type": "Heading",
              "props": { "level": "h1", "text": "Next app with hosted images" },
              "children": []
            },
            "body": {
              "type": "Text",
              "props": {
                "text": "Upload assets to /v1/images first, then reuse the returned URLs inside routed app pages.",
                "variant": "lead"
              },
              "children": []
            },
            "image": {
              "type": "Image",
              "props": {
                "src": "https://<your-deployment>.convex.site/i/img12345",
                "alt": "Hero image",
                "width": 1600,
                "height": 1000
              },
              "children": []
            }
          }
        }
      }
    }
  }'
```

Successful app publishes return JSON like:

```json
{
  "id": "aBcDeFgH",
  "url": "https://<your-app-origin>/app/aBcDeFgH",
  "routes": ["/"]
}
```

## Validation

Run the repo validators with:

```bash
bun test:once
bun run typecheck
bun run lint
bun run build
bun audit --audit-level=high
```

## Additional project docs

- [Self-hosting guide](./docs/self-hosting.md)
- [Deployment guide](./docs/deployment.md)
- [MCP server spec](./docs/MCP.md)
- [Product spec](./docs/product-spec.md)
- [Implementation plan (TDD)](./docs/implementation-plan-tdd.md)
- [Validation contracts](./docs/validation-contracts.md)
