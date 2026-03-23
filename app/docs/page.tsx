import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { TrackEventOnMount } from "@/components/TrackEventOnMount";
import { TrackedCodeBlock } from "@/components/TrackedCodeBlock";

export const metadata: Metadata = {
  title: "API Documentation",
  description:
    "Complete REST API reference for my-site.io. Create, update, list, and delete hosted HTML artifacts with a single curl command. Includes json-render examples for structured agent output.",
  alternates: { canonical: "https://my-site.io/docs" },
};

const API_BASE =
  process.env.NEXT_PUBLIC_CONVEX_SITE_URL ?? "https://YOUR_DEPLOYMENT.convex.site";

function EndpointSection({
  method,
  path,
  id,
  title,
  description,
  curlExample,
  responseExample,
  notes,
}: {
  method: string;
  path: string;
  id: string;
  title: string;
  description: string;
  curlExample: string;
  responseExample: string;
  notes?: string;
}) {
  const methodColors: Record<string, string> = {
    POST: "bg-green-900/40 text-site-green border border-green-800/50",
    PUT: "bg-blue-900/40 text-site-blue-bright border border-blue-800/50",
    GET: "bg-purple-900/40 text-purple-400 border border-purple-800/50",
    DELETE: "bg-red-900/40 text-red-400 border border-red-800/50",
  };

  return (
    <section id={id} className="scroll-mt-8">
      <div className="flex items-center gap-3 mb-3">
        <span
          className={`text-xs font-bold px-2 py-1 rounded ${methodColors[method] ?? "bg-site-bg-elevated text-site-text-muted"}`}
        >
          {method}
        </span>
        <code className="text-base font-mono text-site-text">{path}</code>
      </div>
      <h3 className="text-lg font-semibold text-site-text mb-2">{title}</h3>
      <p className="text-site-text-muted mb-4">{description}</p>

      <h4 className="text-sm font-semibold text-site-text-dim mb-2">
        Example Request
      </h4>
      <TrackedCodeBlock
        copyText={curlExample}
        eventProperties={{ endpoint: path, method }}
      >
        {curlExample}
      </TrackedCodeBlock>

      <h4 className="text-sm font-semibold text-site-text-dim mt-4 mb-2">
        Example Response
      </h4>
      <TrackedCodeBlock
        copyText={responseExample}
        eventProperties={{ endpoint: path, method, kind: "response" }}
      >
        {responseExample}
      </TrackedCodeBlock>

      {notes && (
        <p className="text-sm text-site-text-dim mt-3">{notes}</p>
      )}
    </section>
  );
}

export default function DocsPage() {
  return (
    <>
      <PageHeader />
      <TrackEventOnMount
        event="docs_quickstart_started"
        properties={{ source_surface: "docs" }}
      />

      <main className="max-w-4xl mx-auto px-6 py-12">
        <h1 className="text-3xl font-bold text-site-text mb-2">
          API Documentation
        </h1>
        <p className="text-site-text-muted mb-10">
          Everything you need to create, update, list, and delete hosted HTML
          artifacts via the my-site.io REST API.
        </p>

        {/* Table of Contents */}
        <nav className="mb-12 p-4 bg-site-bg-elevated rounded-lg border border-site-border">
          <h2 className="text-sm font-semibold text-site-text-dim mb-3">
            On This Page
          </h2>
          <ul className="space-y-1 text-sm">
            <li>
              <a
                href="#authentication"
                className="text-site-blue hover:text-site-blue-bright hover:underline"
              >
                Authentication
              </a>
            </li>
            <li>
              <a
                href="#create-artifact"
                className="text-site-blue hover:text-site-blue-bright hover:underline"
              >
                POST /v1/artifacts — Create Artifact
              </a>
            </li>
            <li>
              <a
                href="#update-artifact"
                className="text-site-blue hover:text-site-blue-bright hover:underline"
              >
                PUT /v1/artifacts/:id — Update Artifact
              </a>
            </li>
            <li>
              <a
                href="#list-artifacts"
                className="text-site-blue hover:text-site-blue-bright hover:underline"
              >
                GET /v1/artifacts — List Artifacts
              </a>
            </li>
            <li>
              <a
                href="#delete-artifact"
                className="text-site-blue hover:text-site-blue-bright hover:underline"
              >
                DELETE /v1/artifacts/:id — Delete Artifact
              </a>
            </li>
            <li>
              <a
                href="#json-render"
                className="text-site-blue hover:text-site-blue-bright hover:underline"
              >
                JSON Render — Structured Input
              </a>
            </li>
            <li>
              <a
                href="#catalog-components"
                className="text-site-blue hover:text-site-blue-bright hover:underline"
              >
                Component Catalog
              </a>
            </li>
            <li>
              <a
                href="#error-responses"
                className="text-site-blue hover:text-site-blue-bright hover:underline"
              >
                Error Responses
              </a>
            </li>
          </ul>
        </nav>

        {/* Authentication Section */}
        <section id="authentication" className="mb-12 scroll-mt-8">
          <h2 className="text-2xl font-bold text-site-text mb-4">
            Authentication
          </h2>
          <p className="text-site-text-muted mb-4">
            All API requests require a Bearer token in the{" "}
            <code className="bg-site-bg-elevated px-1.5 py-0.5 rounded text-sm font-mono border border-site-border">
              Authorization
            </code>{" "}
            header. Here&apos;s how to get your API key:
          </p>
          <ol className="list-decimal pl-6 text-site-text-muted space-y-2 mb-6">
            <li>
              <Link href="/auth" className="text-site-blue hover:underline">
                Sign in with GitHub
              </Link>{" "}
              to create or access your dashboard account.
            </li>
            <li>
              Open the{" "}
              <Link
                href="/dashboard"
                className="text-site-blue hover:underline"
              >
                dashboard
              </Link>{" "}
              after sign-in.
            </li>
            <li>
              Generate your API key from the dashboard. It is displayed{" "}
              <strong className="text-site-text">once</strong>, so copy it and store it securely.
            </li>
            <li>
              If you lose your key, regenerate it from the{" "}
              <Link
                href="/dashboard"
                className="text-site-blue hover:underline"
              >
                dashboard
              </Link>
              . Regenerating invalidates the old key.
            </li>
          </ol>
          <p className="text-site-text-muted mb-3">
            Include your key in every request:
          </p>
          <TrackedCodeBlock
            copyText={`Authorization: Bearer your_artifact_api_key`}
            eventProperties={{ endpoint: "authentication", method: "AUTH" }}
          >
            {`Authorization: Bearer your_artifact_api_key`}
          </TrackedCodeBlock>
          <p className="text-sm text-site-text-dim mt-3">
            API keys are prefixed with{" "}
            <code className="bg-site-bg-elevated px-1 py-0.5 rounded text-xs font-mono border border-site-border">
              artifact_
            </code>{" "}
            and should be kept secret. Never commit them to source control.
          </p>
        </section>

        <hr className="border-site-border mb-12" />

        <section className="mb-12 scroll-mt-8">
          <h2 className="text-2xl font-bold text-site-text mb-4">
            Optional Client Headers
          </h2>
          <p className="text-site-text-muted mb-4">
            Agent and SDK callers can send lightweight client metadata for
            better analytics and debugging. These headers are optional and do
            not affect authentication or response shape.
          </p>
          <TrackedCodeBlock
            copyText={`X-Artifact-Title: My Dashboard
X-Client-Name: codex-cli
X-Client-Version: 1.2.3
X-Run-Id: run_abc123`}
            eventProperties={{ endpoint: "client_headers", method: "HEADER" }}
          >
            {`X-Artifact-Title: My Dashboard
X-Client-Name: codex-cli
X-Client-Version: 1.2.3
X-Run-Id: run_abc123`}
          </TrackedCodeBlock>
          <p className="text-sm text-site-text-dim mt-3">
            <code className="bg-site-bg-elevated px-1 py-0.5 rounded text-xs font-mono border border-site-border">
              X-Artifact-Title
            </code>{" "}
            sets a display name for the artifact shown in your dashboard. Supported on POST and PUT.
          </p>
        </section>

        <hr className="border-site-border mb-12" />

        {/* Endpoints */}
        <h2 className="text-2xl font-bold text-site-text mb-8">Endpoints</h2>

        <div className="space-y-12">
          {/* POST /v1/artifacts */}
          <EndpointSection
            method="POST"
            path="/v1/artifacts"
            id="create-artifact"
            title="Create Artifact"
            description="Upload raw HTML and receive a live public URL. The HTML is stored and immediately accessible."
            curlExample={`curl -X POST ${API_BASE}/v1/artifacts \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: text/html" \\
  -H "X-Artifact-Title: My Page" \\
  -d '<html><body><h1>Hello World</h1></body></html>'`}
            responseExample={`{
  "id": "abc123",
  "url": "${API_BASE}/a/abc123"
}`}
            notes="Free tier: max 3 active artifacts with 24-hour expiry. Pro tier: higher limits, no expiry. The X-Artifact-Title header is optional and sets a display name visible in the dashboard."
          />

          {/* PUT /v1/artifacts/:id */}
          <EndpointSection
            method="PUT"
            path="/v1/artifacts/:id"
            id="update-artifact"
            title="Update Artifact"
            description="Replace the HTML content of an existing artifact you own. The public URL stays the same."
            curlExample={`curl -X PUT ${API_BASE}/v1/artifacts/abc123 \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: text/html" \\
  -H "X-Artifact-Title: Updated Title" \\
  -d '<html><body><h1>Updated content</h1></body></html>'`}
            responseExample={`{
  "id": "abc123",
  "url": "${API_BASE}/a/abc123",
  "updated": true
}`}
          />

          {/* GET /v1/artifacts */}
          <EndpointSection
            method="GET"
            path="/v1/artifacts"
            id="list-artifacts"
            title="List Artifacts"
            description="Retrieve a list of all your active artifacts with their metadata."
            curlExample={`curl ${API_BASE}/v1/artifacts \\
  -H "Authorization: Bearer your_artifact_api_key"`}
            responseExample={`[
  {
    "id": "abc123",
    "title": "My Page",
    "url": "${API_BASE}/a/abc123",
    "createdAt": 1710900000000,
    "updatedAt": 1710900000000
  }
]`}
            notes="Only returns your own artifacts. Soft-deleted artifacts are excluded."
          />

          {/* DELETE /v1/artifacts/:id */}
          <EndpointSection
            method="DELETE"
            path="/v1/artifacts/:id"
            id="delete-artifact"
            title="Delete Artifact"
            description="Soft-delete an artifact you own. The public URL will return 404 after deletion."
            curlExample={`curl -X DELETE ${API_BASE}/v1/artifacts/abc123 \\
  -H "Authorization: Bearer your_artifact_api_key"`}
            responseExample={`{
  "id": "abc123",
  "deleted": true
}`}
            notes="Deleting an artifact frees up your quota slot on the free tier."
          />
        </div>

        <hr className="border-site-border my-12" />

        {/* JSON Render */}
        <section id="json-render" className="mb-12 scroll-mt-8">
          <h2 className="text-2xl font-bold text-site-text mb-4">
            <a
              href="https://json-render.dev/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-site-blue hover:text-site-blue-bright transition-colors underline underline-offset-4"
            >
              JSON Render
            </a>{" "}
            — Structured Input
          </h2>
          <p className="text-site-text-muted mb-4">
            Instead of raw HTML, you can send a JSON spec with{" "}
            <code className="bg-site-bg-elevated px-1.5 py-0.5 rounded text-sm font-mono border border-site-border">
              Content-Type: application/json
            </code>
            . The spec is validated and rendered to a full HTML page server-side.
            This is ideal for AI agents and programmatic content generation.
          </p>

          <h3 className="text-lg font-semibold text-site-text mb-3">
            Spec Format
          </h3>
          <p className="text-site-text-muted mb-3">
            A flat tree of elements with ID-based references:
          </p>
          <TrackedCodeBlock
            copyText={`{
  "root": "page",
  "meta": { "title": "My Page", "style": "body { margin: 0; }" },
  "elements": {
    "page": { "type": "div", "children": ["heading", "content"] },
    "heading": { "type": "h1", "text": "Hello World" },
    "content": { "type": "p", "text": "Built from JSON." }
  }
}`}
            eventProperties={{ endpoint: "json-render", method: "SPEC" }}
          >
            {`{
  "root": "page",
  "meta": { "title": "My Page", "style": "body { margin: 0; }" },
  "elements": {
    "page": { "type": "div", "children": ["heading", "content"] },
    "heading": { "type": "h1", "text": "Hello World" },
    "content": { "type": "p", "text": "Built from JSON." }
  }
}`}
          </TrackedCodeBlock>

          <h4 className="text-sm font-semibold text-site-text-dim mt-6 mb-2">
            Element Fields
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border border-site-border rounded-lg">
              <thead>
                <tr className="bg-site-bg-elevated">
                  <th className="text-left px-4 py-3 font-semibold text-site-text-dim border-b border-site-border">
                    Field
                  </th>
                  <th className="text-left px-4 py-3 font-semibold text-site-text-dim border-b border-site-border">
                    Type
                  </th>
                  <th className="text-left px-4 py-3 font-semibold text-site-text-dim border-b border-site-border">
                    Description
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-site-border">
                <tr>
                  <td className="px-4 py-3 font-mono text-xs">type</td>
                  <td className="px-4 py-3 text-site-text-muted">string</td>
                  <td className="px-4 py-3 text-site-text-dim">
                    HTML tag name or catalog component name
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-mono text-xs">props</td>
                  <td className="px-4 py-3 text-site-text-muted">object?</td>
                  <td className="px-4 py-3 text-site-text-dim">
                    HTML attributes or component props.{" "}
                    <code className="text-xs">style</code> accepts objects (camelCase → kebab-case)
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-mono text-xs">children</td>
                  <td className="px-4 py-3 text-site-text-muted">string[]?</td>
                  <td className="px-4 py-3 text-site-text-dim">
                    IDs of child elements. Takes precedence over{" "}
                    <code className="text-xs">text</code>
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-mono text-xs">text</td>
                  <td className="px-4 py-3 text-site-text-muted">string?</td>
                  <td className="px-4 py-3 text-site-text-dim">
                    Text content (HTML-escaped automatically)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <h4 className="text-sm font-semibold text-site-text-dim mt-6 mb-2">
            Example: Create with JSON
          </h4>
          <TrackedCodeBlock
            copyText={`curl -X POST ${API_BASE}/v1/artifacts \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "root": "r",
    "meta": { "title": "Hello" },
    "elements": {
      "r": { "type": "h1", "text": "Hello from JSON!" }
    }
  }'`}
            eventProperties={{ endpoint: "json-render", method: "POST" }}
          >
            {`curl -X POST ${API_BASE}/v1/artifacts \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "root": "r",
    "meta": { "title": "Hello" },
    "elements": {
      "r": { "type": "h1", "text": "Hello from JSON!" }
    }
  }'`}
          </TrackedCodeBlock>

          <p className="text-sm text-site-text-dim mt-3">
            Security: <code className="text-xs">script</code>,{" "}
            <code className="text-xs">iframe</code>,{" "}
            <code className="text-xs">object</code> tags are blocked. Event handler
            attributes (<code className="text-xs">onclick</code>, etc.) and{" "}
            <code className="text-xs">javascript:</code> URLs are rejected.
            Max 500 elements, 50 levels of nesting.
          </p>
        </section>

        <hr className="border-site-border my-12" />

        {/* Component Catalog */}
        <section id="catalog-components" className="mb-12 scroll-mt-8">
          <h2 className="text-2xl font-bold text-site-text mb-4">
            Component Catalog
          </h2>
          <p className="text-site-text-muted mb-6">
            High-level components that expand into pre-styled HTML. Use them as
            the <code className="bg-site-bg-elevated px-1.5 py-0.5 rounded text-sm font-mono border border-site-border">type</code> field
            in any element — no CSS knowledge required. Can be mixed with raw HTML
            elements in the same spec.
          </p>

          <div className="space-y-8">
            {/* metric-card */}
            <div className="p-4 bg-site-bg-elevated rounded-lg border border-site-border">
              <h3 className="text-base font-semibold font-mono text-site-text mb-1">
                metric-card
              </h3>
              <p className="text-sm text-site-text-dim mb-3">
                Single metric display with label, value, and optional trend.
              </p>
              <TrackedCodeBlock
                copyText={`{ "type": "metric-card", "props": { "label": "Revenue", "value": "$4.2M", "trend": "+12%" } }`}
                eventProperties={{ endpoint: "catalog", method: "metric-card" }}
              >
                {`{ "type": "metric-card", "props": { "label": "Revenue", "value": "$4.2M", "trend": "+12%" } }`}
              </TrackedCodeBlock>
            </div>

            {/* stat-grid */}
            <div className="p-4 bg-site-bg-elevated rounded-lg border border-site-border">
              <h3 className="text-base font-semibold font-mono text-site-text mb-1">
                stat-grid
              </h3>
              <p className="text-sm text-site-text-dim mb-3">
                Grid layout for metrics. Accepts children (typically metric-cards).
                Optional <code className="text-xs">columns</code> prop (default: 3).
              </p>
              <TrackedCodeBlock
                copyText={`{ "type": "stat-grid", "props": { "columns": 3 }, "children": ["m1", "m2", "m3"] }`}
                eventProperties={{ endpoint: "catalog", method: "stat-grid" }}
              >
                {`{ "type": "stat-grid", "props": { "columns": 3 }, "children": ["m1", "m2", "m3"] }`}
              </TrackedCodeBlock>
            </div>

            {/* hero */}
            <div className="p-4 bg-site-bg-elevated rounded-lg border border-site-border">
              <h3 className="text-base font-semibold font-mono text-site-text mb-1">
                hero
              </h3>
              <p className="text-sm text-site-text-dim mb-3">
                Hero section with title, subtitle, and optional CTA button.
              </p>
              <TrackedCodeBlock
                copyText={`{ "type": "hero", "props": { "title": "Welcome", "subtitle": "Build something great", "ctaText": "Get Started", "ctaHref": "/start" } }`}
                eventProperties={{ endpoint: "catalog", method: "hero" }}
              >
                {`{ "type": "hero", "props": { "title": "Welcome", "subtitle": "Build something great", "ctaText": "Get Started", "ctaHref": "/start" } }`}
              </TrackedCodeBlock>
            </div>

            {/* card */}
            <div className="p-4 bg-site-bg-elevated rounded-lg border border-site-border">
              <h3 className="text-base font-semibold font-mono text-site-text mb-1">
                card
              </h3>
              <p className="text-sm text-site-text-dim mb-3">
                Generic container with optional title/subtitle. Accepts children for content.
              </p>
              <TrackedCodeBlock
                copyText={`{ "type": "card", "props": { "title": "Settings", "subtitle": "Manage your account" }, "children": ["content"] }`}
                eventProperties={{ endpoint: "catalog", method: "card" }}
              >
                {`{ "type": "card", "props": { "title": "Settings", "subtitle": "Manage your account" }, "children": ["content"] }`}
              </TrackedCodeBlock>
            </div>

            {/* data-table */}
            <div className="p-4 bg-site-bg-elevated rounded-lg border border-site-border">
              <h3 className="text-base font-semibold font-mono text-site-text mb-1">
                data-table
              </h3>
              <p className="text-sm text-site-text-dim mb-3">
                Renders a styled table from structured data. Pass column headers and row arrays.
              </p>
              <TrackedCodeBlock
                copyText={`{ "type": "data-table", "props": { "columns": ["Name", "Role", "Status"], "rows": [["Alice", "Engineer", "Active"], ["Bob", "Designer", "Away"]] } }`}
                eventProperties={{ endpoint: "catalog", method: "data-table" }}
              >
                {`{ "type": "data-table", "props": {
  "columns": ["Name", "Role", "Status"],
  "rows": [["Alice", "Engineer", "Active"], ["Bob", "Designer", "Away"]]
} }`}
              </TrackedCodeBlock>
            </div>

            {/* section-header */}
            <div className="p-4 bg-site-bg-elevated rounded-lg border border-site-border">
              <h3 className="text-base font-semibold font-mono text-site-text mb-1">
                section-header
              </h3>
              <p className="text-sm text-site-text-dim mb-3">
                Section title with optional subtitle.
              </p>
              <TrackedCodeBlock
                copyText={`{ "type": "section-header", "props": { "title": "Features", "subtitle": "Everything included" } }`}
                eventProperties={{ endpoint: "catalog", method: "section-header" }}
              >
                {`{ "type": "section-header", "props": { "title": "Features", "subtitle": "Everything included" } }`}
              </TrackedCodeBlock>
            </div>

            {/* badge */}
            <div className="p-4 bg-site-bg-elevated rounded-lg border border-site-border">
              <h3 className="text-base font-semibold font-mono text-site-text mb-1">
                badge
              </h3>
              <p className="text-sm text-site-text-dim mb-3">
                Pill-shaped label. Variants:{" "}
                <code className="text-xs">default</code>,{" "}
                <code className="text-xs">success</code>,{" "}
                <code className="text-xs">warning</code>,{" "}
                <code className="text-xs">error</code>.
              </p>
              <TrackedCodeBlock
                copyText={`{ "type": "badge", "props": { "text": "Live", "variant": "success" } }`}
                eventProperties={{ endpoint: "catalog", method: "badge" }}
              >
                {`{ "type": "badge", "props": { "text": "Live", "variant": "success" } }`}
              </TrackedCodeBlock>
            </div>

            {/* blockquote-card */}
            <div className="p-4 bg-site-bg-elevated rounded-lg border border-site-border">
              <h3 className="text-base font-semibold font-mono text-site-text mb-1">
                blockquote-card
              </h3>
              <p className="text-sm text-site-text-dim mb-3">
                Styled quote with optional author and source attribution.
              </p>
              <TrackedCodeBlock
                copyText={`{ "type": "blockquote-card", "props": { "quote": "Ship it.", "author": "Every PM", "source": "Every standup" } }`}
                eventProperties={{ endpoint: "catalog", method: "blockquote-card" }}
              >
                {`{ "type": "blockquote-card", "props": { "quote": "Ship it.", "author": "Every PM", "source": "Every standup" } }`}
              </TrackedCodeBlock>
            </div>

            {/* cta-button */}
            <div className="p-4 bg-site-bg-elevated rounded-lg border border-site-border">
              <h3 className="text-base font-semibold font-mono text-site-text mb-1">
                cta-button
              </h3>
              <p className="text-sm text-site-text-dim mb-3">
                Call-to-action link styled as a button. Variants:{" "}
                <code className="text-xs">primary</code> (filled),{" "}
                <code className="text-xs">secondary</code> (outline).
              </p>
              <TrackedCodeBlock
                copyText={`{ "type": "cta-button", "props": { "text": "Sign Up", "href": "/signup", "variant": "primary" } }`}
                eventProperties={{ endpoint: "catalog", method: "cta-button" }}
              >
                {`{ "type": "cta-button", "props": { "text": "Sign Up", "href": "/signup", "variant": "primary" } }`}
              </TrackedCodeBlock>
            </div>

            {/* nav-bar */}
            <div className="p-4 bg-site-bg-elevated rounded-lg border border-site-border">
              <h3 className="text-base font-semibold font-mono text-site-text mb-1">
                nav-bar
              </h3>
              <p className="text-sm text-site-text-dim mb-3">
                Navigation bar with brand name and link items.
              </p>
              <TrackedCodeBlock
                copyText={`{ "type": "nav-bar", "props": { "brand": "Acme", "links": [{ "label": "Home", "href": "/" }, { "label": "Docs", "href": "/docs" }] } }`}
                eventProperties={{ endpoint: "catalog", method: "nav-bar" }}
              >
                {`{ "type": "nav-bar", "props": {
  "brand": "Acme",
  "links": [{ "label": "Home", "href": "/" }, { "label": "Docs", "href": "/docs" }]
} }`}
              </TrackedCodeBlock>
            </div>

            {/* footer */}
            <div className="p-4 bg-site-bg-elevated rounded-lg border border-site-border">
              <h3 className="text-base font-semibold font-mono text-site-text mb-1">
                footer
              </h3>
              <p className="text-sm text-site-text-dim mb-3">
                Page footer with text and optional links.
              </p>
              <TrackedCodeBlock
                copyText={`{ "type": "footer", "props": { "text": "© 2026 Acme Inc", "links": [{ "label": "Privacy", "href": "/privacy" }] } }`}
                eventProperties={{ endpoint: "catalog", method: "footer" }}
              >
                {`{ "type": "footer", "props": {
  "text": "© 2026 Acme Inc",
  "links": [{ "label": "Privacy", "href": "/privacy" }]
} }`}
              </TrackedCodeBlock>
            </div>
          </div>

          <h3 className="text-lg font-semibold text-site-text mt-8 mb-3">
            Full Example — Dashboard with Catalog
          </h3>
          <TrackedCodeBlock
            copyText={`curl -X POST ${API_BASE}/v1/artifacts \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "root": "page",
    "elements": {
      "page": { "type": "div", "children": ["nav", "hero", "grid", "table", "foot"] },
      "nav": { "type": "nav-bar", "props": { "brand": "Acme", "links": [{"label": "Home", "href": "/"}] } },
      "hero": { "type": "hero", "props": { "title": "Dashboard", "subtitle": "Real-time overview" } },
      "grid": { "type": "stat-grid", "children": ["m1", "m2", "m3"] },
      "m1": { "type": "metric-card", "props": { "label": "Users", "value": "1,234", "trend": "+12%" } },
      "m2": { "type": "metric-card", "props": { "label": "Revenue", "value": "$42K", "trend": "+8%" } },
      "m3": { "type": "metric-card", "props": { "label": "Uptime", "value": "99.9%" } },
      "table": { "type": "data-table", "props": { "columns": ["Service", "Status"], "rows": [["API", "Healthy"], ["Auth", "Healthy"]] } },
      "foot": { "type": "footer", "props": { "text": "© 2026 Acme" } }
    }
  }'`}
            eventProperties={{ endpoint: "catalog", method: "full-example" }}
          >
            {`curl -X POST ${API_BASE}/v1/artifacts \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "root": "page",
    "elements": {
      "page": { "type": "div", "children": ["nav", "hero", "grid", "table", "foot"] },
      "nav": { "type": "nav-bar", "props": { "brand": "Acme", "links": [{"label": "Home", "href": "/"}] } },
      "hero": { "type": "hero", "props": { "title": "Dashboard", "subtitle": "Real-time overview" } },
      "grid": { "type": "stat-grid", "children": ["m1", "m2", "m3"] },
      "m1": { "type": "metric-card", "props": { "label": "Users", "value": "1,234", "trend": "+12%" } },
      "m2": { "type": "metric-card", "props": { "label": "Revenue", "value": "$42K", "trend": "+8%" } },
      "m3": { "type": "metric-card", "props": { "label": "Uptime", "value": "99.9%" } },
      "table": { "type": "data-table", "props": { "columns": ["Service", "Status"], "rows": [["API", "Healthy"], ["Auth", "Healthy"]] } },
      "foot": { "type": "footer", "props": { "text": "© 2026 Acme" } }
    }
  }'`}
          </TrackedCodeBlock>
        </section>

        <hr className="border-site-border my-12" />

        {/* Error Responses */}
        <section id="error-responses" className="mb-12 scroll-mt-8">
          <h2 className="text-2xl font-bold text-site-text mb-4">
            Error Responses
          </h2>
          <p className="text-site-text-muted mb-6">
            All errors return JSON with an{" "}
            <code className="bg-site-bg-elevated px-1.5 py-0.5 rounded text-sm font-mono border border-site-border">
              error
            </code>{" "}
            field describing what went wrong.
          </p>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border border-site-border rounded-lg">
              <thead>
                <tr className="bg-site-bg-elevated">
                  <th className="text-left px-4 py-3 font-semibold text-site-text-dim border-b border-site-border">
                    Status Code
                  </th>
                  <th className="text-left px-4 py-3 font-semibold text-site-text-dim border-b border-site-border">
                    Meaning
                  </th>
                  <th className="text-left px-4 py-3 font-semibold text-site-text-dim border-b border-site-border">
                    When It Happens
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-site-border">
                <tr>
                  <td className="px-4 py-3">
                    <code className="bg-red-900/30 text-red-400 px-1.5 py-0.5 rounded font-mono text-xs">
                      401
                    </code>
                  </td>
                  <td className="px-4 py-3 text-site-text-muted">Unauthorized</td>
                  <td className="px-4 py-3 text-site-text-dim">
                    Missing, invalid, or malformed{" "}
                    <code className="bg-site-bg-elevated px-1 py-0.5 rounded text-xs font-mono border border-site-border">
                      Authorization
                    </code>{" "}
                    header.
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3">
                    <code className="bg-yellow-900/30 text-yellow-400 px-1.5 py-0.5 rounded font-mono text-xs">
                      402
                    </code>
                  </td>
                  <td className="px-4 py-3 text-site-text-muted">
                    Payment Required
                  </td>
                  <td className="px-4 py-3 text-site-text-dim">
                    Free tier artifact limit reached. Upgrade to Pro for more
                    artifacts.
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3">
                    <code className="bg-orange-900/30 text-orange-400 px-1.5 py-0.5 rounded font-mono text-xs">
                      413
                    </code>
                  </td>
                  <td className="px-4 py-3 text-site-text-muted">
                    Payload Too Large
                  </td>
                  <td className="px-4 py-3 text-site-text-dim">
                    HTML body exceeds the maximum size limit (5 MB).
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3">
                    <code className="bg-orange-900/30 text-orange-400 px-1.5 py-0.5 rounded font-mono text-xs">
                      415
                    </code>
                  </td>
                  <td className="px-4 py-3 text-site-text-muted">
                    Unsupported Media Type
                  </td>
                  <td className="px-4 py-3 text-site-text-dim">
                    <code className="bg-site-bg-elevated px-1 py-0.5 rounded text-xs font-mono border border-site-border">
                      Content-Type
                    </code>{" "}
                    is not{" "}
                    <code className="bg-site-bg-elevated px-1 py-0.5 rounded text-xs font-mono border border-site-border">
                      text/html
                    </code>{" "}
                    or{" "}
                    <code className="bg-site-bg-elevated px-1 py-0.5 rounded text-xs font-mono border border-site-border">
                      application/json
                    </code>
                    .
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3">
                    <code className="bg-red-900/30 text-red-400 px-1.5 py-0.5 rounded font-mono text-xs">
                      429
                    </code>
                  </td>
                  <td className="px-4 py-3 text-site-text-muted">
                    Too Many Requests
                  </td>
                  <td className="px-4 py-3 text-site-text-dim">
                    Per-API-key rate limit exceeded. Check the{" "}
                    <code className="bg-site-bg-elevated px-1 py-0.5 rounded text-xs font-mono border border-site-border">
                      Retry-After
                    </code>{" "}
                    header for when to retry.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <h3 className="text-base font-semibold text-site-text-dim mt-6 mb-2">
            Example Error Response
          </h3>
          <TrackedCodeBlock
            copyText={`{
  "error": "Unauthorized"
}`}
            eventProperties={{ endpoint: "error_responses", method: "JSON" }}
          >
            {`{
  "error": "Unauthorized"
}`}
          </TrackedCodeBlock>
        </section>

        {/* Acceptable Use Policy Link */}
        <section className="mb-12 p-4 bg-site-bg-elevated rounded-lg border border-site-border">
          <p className="text-sm text-site-text-muted">
            By using the my-site.io API, you agree to our{" "}
            <Link
              href="/policy"
              className="text-site-blue hover:underline font-medium"
            >
              Acceptable Use Policy
            </Link>
            . Content that violates the policy may be removed without notice.
          </p>
        </section>
      </main>
    </>
  );
}
