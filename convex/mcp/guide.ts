/**
 * MCP guide content for The Artifact. Single source of truth for what the
 * agent sees about this service.
 *
 * Exports:
 *   - MCP_INSTRUCTIONS: condensed (~700 tokens) — wired into the server's
 *     `initialize` response so it loads at session start.
 *   - MCP_GUIDE_URI / MCP_GUIDE_MIME / MCP_GUIDE_NAME: resource metadata.
 *   - MCP_GUIDE: full (~2500 tokens) — served via both the `get_guide`
 *     tool and the `artifact://guide` MCP resource so agents can pull
 *     depth on demand.
 *
 * Updating this file updates agent-facing behaviour everywhere.
 */

export const MCP_GUIDE_URI = "artifact://guide";
export const MCP_GUIDE_NAME = "The Artifact agent guide";
export const MCP_GUIDE_MIME = "text/markdown";
export const MCP_GUIDE_DESCRIPTION =
  "Full agent guide: positioning, plans, HTML conventions, lifecycle, error semantics, examples.";

export const MCP_INSTRUCTIONS = `# The Artifact — MCP server

You have access to The Artifact, an API-first static page host designed for
AI agents. Use it when the user wants a shareable URL for HTML content you
produced — landing pages, reports, demos, receipts, dashboards. All pages
get a stable public URL that works in any browser, no auth required to
view.

## Tools available

- \`publish_page(html, title?)\` — publish raw HTML, return URL + pageId.
- \`publish_json_page(spec, title?)\` — publish a sanitised JSON render
  spec when you prefer structured output over raw HTML strings.
- \`get_page(pageId)\` — fetch the stored HTML + metadata.
- \`update_page(pageId, html, title?)\` — replace content with raw HTML;
  URL is stable.
- \`update_json_page(pageId, spec, title?)\` — same as update_page, but
  takes a render spec (the spec-native counterpart to publish_json_page).
- \`delete_page(pageId)\` — soft-delete (destructive; client will confirm).
- \`list_pages(limit?)\` — enumerate the connected workspace's pages.
- \`get_guide()\` — return this guide's full body for deeper reference.

## Lifecycle — the canonical pattern

Publish once, then \`update_page\` as many times as you need to iterate.
The URL stays the same across updates, so any link you already shared
remains valid. Use \`delete_page\` only when the page is truly stale.
**Never call \`publish_page\` twice for the same "version" of a page** —
that creates two URLs; share confusion ensues.

## Plans and limits (v0)

- **Free**: up to 3 active pages at a time, 24-hour expiry. When you hit
  the limit, \`publish_page\` returns isError with a clear upgrade pointer.
- **Pro**: unlimited pages, no expiry.

Max HTML body per page: 5 MB. Title max: 200 chars. Pages belong to a
single workspace bound at token-issue time — you can't cross workspaces.

## HTML conventions (CRITICAL — agents miss this)

Pages are served with a strict sandbox CSP:

- **Inline scripts WORK.** \`<script>const x = 1;</script>\` executes.
- **External scripts DO NOT WORK.** \`<script src="https://cdn…"></script>\`
  is blocked. Do not rely on CDN libraries (Tailwind CDN, React, etc.) —
  inline everything or use a framework-free approach.
- **Inline styles and \`<style>\` blocks WORK.** External stylesheets are
  blocked. Same rule as scripts: inline.
- **Images, fonts, fetch(), media FROM ANYWHERE WORK.** You can
  \`<img src="https://...">\`, load Google Fonts, call public APIs with
  \`fetch()\`.
- \`javascript:\` URLs and non-image \`data:\` URLs are REJECTED by the JSON
  renderer (the call fails with a validation error). Raw HTML lets them
  through but the browser CSP still blocks script execution.
- Pages render inside an iframe-like sandbox — no access to the host
  page. Self-contained is the design.

Prefer a single self-contained HTML document. Include a \`<!doctype html>\`
declaration and a \`<meta name="viewport">\` for mobile.

## Raw HTML vs JSON render spec

Use \`publish_page\` (raw HTML) when:
- You already have well-formed HTML.
- You need inline scripts, charts, complex layouts, or external images.
- Max flexibility.

Use \`publish_json_page\` (JSON spec) when:
- You're a structured-output model and generating HTML strings is
  error-prone (broken tags, unescaped content).
- You want strict input validation (event handlers and dangerous URLs
  cause the call to fail loudly rather than silently succeeding).
- Your page is a tree of simple elements (divs, headings, tables, lists).

**For per-element layout, put a \`style\` object in each element's
\`props\`. For \`:hover\`, \`@media\`, \`@keyframes\`, or CSS custom
properties, put raw CSS text in \`meta.style\` — it is emitted verbatim
into a \`<style>\` block in the document head, so all normal CSS
features work (use class selectors to target elements).**

## Error semantics per tool

Errors surface as \`isError: true\` in the response \`content\`, not as
JSON-RPC errors, so the text tells the user what happened.

- \`publish_page\`: quota exceeded, empty html, HTML too large, sandbox
  workspace limit reached.
- \`get_page\`: page not found, page belongs to another workspace
  (reported as not found to avoid leaking existence).
- \`update_page\`: page not found, workspace mismatch, empty html.
- \`delete_page\`: page not found, workspace mismatch.
- \`list_pages\`: invalid limit (non-integer or out of 1..100 range).

Call \`get_guide()\` (or read \`artifact://guide\` resource) for the full
reference with worked examples.`;

export const MCP_GUIDE = `# The Artifact — Agent Guide (full)

## What this is

The Artifact is an API-first static page host. You (an AI agent) publish
an HTML document, get back a stable public URL, and share it with the
user. Pages are meant to be small, self-contained, and share-ready —
landing pages, status reports, invoices, dashboards, one-page explainers,
demo pages, interactive widgets.

It is NOT a CMS, not a general-purpose web host, not a blog platform.
The design optimises for "model produces content → user gets a link",
not for human content editing.

## Plans and quotas

| Capability        | Free                      | Pro                    |
|-------------------|---------------------------|------------------------|
| Active pages      | 3                         | Unlimited              |
| Page retention    | 24 hours then auto-expire | Permanent              |
| Max HTML body     | 5 MB                      | 5 MB                   |
| Title max         | 200 chars                 | 200 chars              |
| JSON spec max     | 500 elements, 50 depth    | 500 elements, 50 depth |

When a free-tier workspace hits the 3-page cap, \`publish_page\` and
\`publish_json_page\` return an \`isError: true\` result with a pointer to
upgrade. Tell the user the workspace is full, suggest deleting an old
page with \`delete_page\` or upgrading to Pro at https://artifact.ianhsiao.me/.

## Workspace model

Each MCP bearer token binds to exactly ONE workspace (the user's default
workspace at the time they approved the connector). All tools operate
against that workspace. You cannot see, fetch, modify, or delete pages
in other workspaces — they appear as "not found" even when they exist.

To switch workspaces, the user removes and re-adds the connector. You
don't need to worry about workspace routing — the token tells us where
the page belongs.

## Tool catalog

### publish_page(html, title?) → { pageId, url, expiresAt }

Creates a new page from raw HTML. Returns the public URL and pageId.
Use this when you have HTML ready to ship.

Example call:
\`\`\`
publish_page({
  html: "<!doctype html><html><body><h1>Q3 report</h1>…</body></html>",
  title: "Q3 Sales Report"
})
\`\`\`

Example response text:
\`\`\`
Published pageId abc123 → https://artifact.ianhsiao.me/a/abc123/q3-sales-report
Expires 2026-04-19T12:00:00Z (free tier)
\`\`\`

### publish_json_page(spec, title?) → { pageId, url, expiresAt }

Creates a new page from a flat-tree JSON spec. Use this when you want the
server to handle HTML generation + sanitisation for you.

Spec shape:
\`\`\`json
{
  "root": "root",
  "elements": {
    "root":    { "type": "div", "children": ["heading", "para"] },
    "heading": { "type": "h1", "text": "Hello" },
    "para":    { "type": "p",  "text": "First paragraph." }
  },
  "meta": {
    "title": "Example",
    "viewport": "width=device-width",
    "style": "body { font-family: system-ui } .cta:hover { transform: translateY(-1px) } @media (max-width: 600px) { .cta { width: 100% } }"
  }
}
\`\`\`

Constraints:
- root must be a key in elements.
- Each element must have a "type" (HTML tag name).
- text or children (not both). If children, each is an element id.
- props is an object of string/number/boolean attributes; style can be a
  nested object of camelCase CSS.
- Event handlers (onclick, onload, etc.) cause the spec to be REJECTED.
- \`javascript:\` URLs and non-image \`data:\` URLs cause the spec to be REJECTED.
- Max 500 elements, max 50 levels of nesting.

If validation fails, the tool returns \`isError: true\` with the reason.

**Styling: how \`props.style\` + \`meta.style\` compose (no \`!important\`
needed).**

\`props.style\` objects are interned into auto-generated classes emitted
into the document's head stylesheet — NOT as inline \`style="..."\`
attributes. Two consequences that matter for authors:

1. **Identical \`props.style\` objects share one class.** Ten elements
   with the same styling cost 1× the CSS on the wire, not 10×.
2. **\`meta.style\` rules follow the generated rules in source order,
   so author CSS wins the cascade by position — no \`!important\`
   needed** to override a base \`props.style\` from within \`meta.style\`.

Split by what each layer can express:

- \`props.style\` (per-element object) — static layout, colour, spacing,
  flex/grid: \`{ display: "flex", padding: "2rem", color: "#333" }\`.
- \`meta.style\` (raw CSS text, single head \`<style>\` block) — anything
  inline can't do: \`:hover\`, \`@media\`, \`@keyframes\`, pseudo-elements,
  CSS custom properties, \`:root\` variables.
- Reach for class selectors to target elements in \`meta.style\` (set
  them via \`props.class\` or \`props.className\`). Example:
  \`{ "type": "a", "props": { "class": "cta" } }\` paired with
  \`"meta": { "style": "@media (max-width: 640px) { .cta { width: 100% } }" }\`.

Combined, JSON-spec + \`meta.style\` is genuinely peer with raw HTML for
"nice" interactive / responsive pages — and keeps the safety-by-
construction wins (event handlers, dangerous URLs, unescaped content)
intact.

### get_page(pageId) → { html, title, createdAt, url, viewCount, ... }

Fetches the stored HTML + metadata. Returns \`isError\` if the page is
deleted, expired, or belongs to another workspace.

### update_page(pageId, html, title?) → { url, updatedAt }

Replaces the stored HTML with the raw HTML you pass in. URL is stable
across updates — use this to iterate on a page without breaking any
link already shared.

The URL slug is regenerated from the new title if provided, but the
canonical URL \`/a/{pageId}\` still works — browsers hitting the old
slugged URL get the new content.

For pages originally published via \`publish_json_page\`, prefer
\`update_json_page\` below so you stay on the safety-by-construction
path; or render the new spec to HTML locally and call this.

### update_json_page(pageId, spec, title?) → { url, updatedAt }

Spec-native counterpart to \`update_page\`. Same contract (URL stable,
workspace-scoped), same spec grammar as \`publish_json_page\`. The
server re-runs the full spec validation on the replacement, so event
handlers and dangerous URLs still get rejected on the way in.

Errors: \`isError:"Page not found"\` when the page is deleted, expired,
or in another workspace; \`isError\` with the validator reason on
invalid specs.

### delete_page(pageId) → { deleted: true }

Soft-deletes the page. Public URL starts returning 404. Flagged as a
destructive tool so MCP clients prompt for user confirmation before
invoking.

Idempotent: deleting an already-deleted page returns "not found", not
an error.

### list_pages(limit?) → { pages: [...], total }

Lists active (non-deleted, non-expired) pages in the workspace. Sorted
newest first. Default limit 20, max 100.

Response includes createdAt, updatedAt, expiresAt (if free tier),
byteSize, viewCount per page. Use these to reason about which pages to
update vs which to delete.

### get_guide() → text/markdown

Returns this document. Useful if the MCP client didn't surface the
server \`instructions\` field or the \`artifact://guide\` resource.

## HTML authoring rules

Pages are served under a strict Content-Security-Policy:

\`\`\`
sandbox allow-scripts;
default-src 'none';
script-src 'unsafe-inline';
style-src 'unsafe-inline';
img-src * data: blob:;
font-src * data:;
media-src * data: blob:;
connect-src *;
\`\`\`

What this means in practice:

1. **Inline scripts work.** \`<script>console.log(1)</script>\` executes.
2. **External scripts are blocked.** \`<script src="https://cdn.…"></script>\`
   will not load. Do NOT link to Tailwind CDN, jQuery, React, etc. —
   either inline them (rarely worth it) or write framework-free code.
3. **Inline styles work.** \`<style>\` blocks and \`style="…"\` attributes.
4. **External stylesheets are blocked.** No \`<link rel="stylesheet">\`
   to external hosts. Inline your CSS.
5. **Images, fonts, media, fetch() from anywhere work.** You CAN:
   - \`<img src="https://example.com/pic.jpg">\`
   - \`<link rel="stylesheet" href="https://fonts.googleapis.com/…">\`
     → wait, stylesheets from any origin are BLOCKED by style-src. Use
     \`@import\` or a \`<style>\` block instead.
   - Actually: for Google Fonts specifically, use the \`<link>\` form is
     blocked; use \`@import url("…")\` inside \`<style>\` instead, which
     counts as inline style and works.
   - \`fetch("https://api.example.com/…")\` works.
6. **Forms work.** Submit to any origin via \`<form action="…">\`.
7. **Event handlers (inline onclick etc.) work** in raw HTML. The JSON
   renderer REJECTS specs containing them — use inline \`<script>\` plus
   \`addEventListener\` inside raw HTML instead.

Patterns that work well:
- Single-file HTML with inline \`<style>\` and \`<script>\`.
- Tailwind-equivalent via raw CSS (media queries, flex, grid).
- Chart.js via inlined library in a \`<script>\` tag (if you fetched
  the library content into your reply).
- System fonts (\`font-family: system-ui, -apple-system, sans-serif\`).
- SVG icons inlined directly in markup.

Patterns that fail:
- \`<script src="https://cdn.tailwindcss.com">\` — blocked.
- \`<link rel="stylesheet" href="...">\` to any origin — blocked.
- Reading or writing \`parent.\` / \`window.top.\` — sandbox prevents it.
- Assuming cookies or localStorage persist across page views — the
  sandbox isolates each load.

## Worked examples

### Example 1 — simple landing page, free tier

\`\`\`
publish_page({
  html: \`<!doctype html><html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Acme Coffee</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 640px; margin: 3rem auto; padding: 0 1rem; }
    h1 { font-size: 2.5rem; }
    .cta { display: inline-block; padding: 0.75rem 1.5rem; background: #d97706; color: white; text-decoration: none; border-radius: 6px; }
  </style>
</head>
<body>
  <h1>Acme Coffee</h1>
  <p>Small-batch roastery in Oakland. Open 7–3 daily.</p>
  <a class="cta" href="https://maps.google.com/?q=Acme+Coffee+Oakland">Directions →</a>
</body>
</html>\`,
  title: "Acme Coffee"
})
\`\`\`

### Example 2 — iterate on a page

\`\`\`
// First publish
const { pageId, url } = publish_page({ html: "<h1>Draft v1</h1>", title: "Draft" });

// User asks for a change — UPDATE, don't re-publish:
update_page({ pageId, html: "<h1>Draft v2</h1>" });

// URL is still the same. Share confusion avoided.
\`\`\`

### Example 2b — iterate on a spec-published page

If you originally used \`publish_json_page\`, you have two update paths.
Both keep the same URL / pageId:

\`\`\`
// Option A — stay spec-native (recommended):
update_json_page({ pageId, spec: { ...updatedSpec, meta: { ...newMeta } } })

// Option B — render the new spec to HTML locally and use update_page:
update_page({ pageId, html: renderMySpecToHtmlLocally(updatedSpec) })
\`\`\`

\`update_page\` always works (the stored artifact is HTML under the
hood), but \`update_json_page\` preserves the safety-by-construction
properties — event handlers and dangerous URLs still get rejected on
the way in.

### Example 3 — publish via JSON render spec

\`\`\`
publish_json_page({
  spec: {
    root: "root",
    elements: {
      root: {
        type: "div",
        props: { style: { fontFamily: "system-ui", padding: "2rem", maxWidth: "640px", margin: "0 auto" } },
        children: ["h", "p", "cta"],
      },
      h:   { type: "h1", text: "Monthly report" },
      p:   { type: "p",  text: "Sales are up 12% MoM." },
      cta: {
        type: "a",
        props: {
          class: "cta",
          href: "#details",
          style: { display: "inline-block", padding: "0.75rem 1.5rem", background: "#d97706", color: "#fff", borderRadius: "6px" },
        },
        text: "See details →",
      },
    },
    meta: {
      title: "Monthly report",
      viewport: "width=device-width, initial-scale=1",
      style: ".cta:hover { transform: translateY(-1px) } @media (max-width: 640px) { .cta { display: block } }",
    },
  },
  title: "Monthly report",
})
\`\`\`

Notice how \`props.style\` carries the static per-element styling while
\`meta.style\` carries the \`:hover\` state and mobile breakpoint — and the
\`meta.style\` rules work without \`!important\` because they follow the
generated \`props.style\` rules in cascade order.

### Example 4 — cleanup at the end of a long session

\`\`\`
const { pages } = list_pages({ limit: 100 });
// Show user: pages.map(p => \`\${p.pageId} — \${p.title} (\${p.createdAt})\`)
// For pages the user confirms are stale:
for (const p of stalePages) {
  delete_page({ pageId: p.pageId });
}
\`\`\`

## Error modes reference

| Tool | Condition | Response |
|------|-----------|----------|
| publish_page | empty html | \`isError\` "html is empty" |
| publish_page | html > 5 MB | \`isError\` with size message |
| publish_page | free-tier 3-page cap | \`isError\` with upgrade pointer |
| publish_page | sandbox workspace limit | \`isError\` "claim this workspace" |
| publish_json_page | invalid spec shape | \`isError\` with validator reason |
| publish_json_page | element not in catalog | \`isError\` with unknown type |
| publish_json_page | event handler in props / dangerous URL | \`isError\` "Disallowed attribute" |
| get_page | page not found / deleted / expired | \`isError\` "Page not found" |
| get_page | page in another workspace | \`isError\` "Page not found" |
| update_page | page not found / workspace mismatch | \`isError\` "Page not found" |
| update_json_page | same as publish_json_page + page-not-found | \`isError\` |
| delete_page | page not found | \`isError\` "Page not found" |
| list_pages | invalid limit | JSON-RPC -32602 invalid params |

At the JSON-RPC level, unknown tool names return -32601 (method not
found) and malformed arguments return -32602 (invalid params).

## Tips for agents

- If the user wants a "nice" page (landing, report, receipt), take the
  time to inline good CSS — system fonts, reasonable spacing, a clear
  hierarchy. A well-styled page at a URL is higher-signal than a
  perfect document dumped in chat.
- When in doubt about whether a capability works, try \`publish_page\`
  with a minimal test snippet and tell the user "let me verify…".
- Don't ask the user "do you want free-tier?" — just publish. If the
  user is Pro, it's permanent; if free, it expires in 24h, and we
  tell them in the response.
- Prefer \`update_page\` to re-publishing for the same iteration. URL
  stability is a feature.
`;
