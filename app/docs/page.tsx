import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { TrackEventOnMount } from "@/components/TrackEventOnMount";
import { TrackedCodeBlock } from "@/components/TrackedCodeBlock";

export const metadata: Metadata = {
  title: "API Documentation",
  description:
    "Complete REST API reference for my-site.io. Upload images, publish HTML artifacts, store reusable JSON datasets, and create routed NextAppSpec apps with stable public URLs.",
  alternates: { canonical: "https://my-site.io/docs" },
};

const API_BASE =
  process.env.NEXT_PUBLIC_CONVEX_SITE_URL ?? "https://YOUR_DEPLOYMENT.convex.site";
const APP_BASE =
  process.env.NEXT_PUBLIC_APP_URL ?? "https://www.my-site.io";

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
          Everything you need to upload images, publish HTML artifacts, store
          reusable datasets, and create routed apps via the my-site.io REST API.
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
                href="#create-image"
                className="text-site-blue hover:text-site-blue-bright hover:underline"
              >
                POST /v1/images — Upload Image
              </a>
            </li>
            <li>
              <a
                href="#list-images"
                className="text-site-blue hover:text-site-blue-bright hover:underline"
              >
                GET /v1/images — List Images
              </a>
            </li>
            <li>
              <a
                href="#delete-image"
                className="text-site-blue hover:text-site-blue-bright hover:underline"
              >
                DELETE /v1/images/:id — Delete Image
              </a>
            </li>
            <li>
              <a
                href="#create-dataset"
                className="text-site-blue hover:text-site-blue-bright hover:underline"
              >
                POST /v1/datasets — Create Dataset
              </a>
            </li>
            <li>
              <a
                href="#list-datasets"
                className="text-site-blue hover:text-site-blue-bright hover:underline"
              >
                GET /v1/datasets — List Datasets
              </a>
            </li>
            <li>
              <a
                href="#update-dataset"
                className="text-site-blue hover:text-site-blue-bright hover:underline"
              >
                PUT /v1/datasets/:name — Update Dataset
              </a>
            </li>
            <li>
              <a
                href="#delete-dataset"
                className="text-site-blue hover:text-site-blue-bright hover:underline"
              >
                DELETE /v1/datasets/:name — Delete Dataset
              </a>
            </li>
            <li>
              <a
                href="#read-dataset"
                className="text-site-blue hover:text-site-blue-bright hover:underline"
              >
                GET /d/:workspaceId/:name.json — Read Dataset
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
                href="#apps-api"
                className="text-site-blue hover:text-site-blue-bright hover:underline"
              >
                Multi-Page Apps (NEW)
              </a>
            </li>
            <li>
              <a
                href="#catalog-ai"
                className="text-site-blue hover:text-site-blue-bright hover:underline"
              >
                AI Integration — Catalog Endpoints (NEW)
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
            header. You can either bootstrap a sandbox workspace programmatically or sign in and manage a claimed workspace from the dashboard:
          </p>
          <ol className="list-decimal pl-6 text-site-text-muted space-y-2 mb-6">
            <li>
              Agent-first path: call{" "}
              <code className="bg-site-bg-elevated px-1 py-0.5 rounded text-xs font-mono border border-site-border">
                POST /v1/workspaces
              </code>{" "}
              to get an unclaimed workspace key and claim URL instantly.
            </li>
            <li>
              Human-claim path: visit the claim URL and sign in with GitHub to unlock claimed-workspace capabilities such as apps.
            </li>
            <li>
              <Link href="/auth" className="text-site-blue hover:underline">
                Sign in with GitHub
              </Link>{" "}
              to create or access your dashboard account directly.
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
            and should be kept secret. Use{" "}
            <code className="bg-site-bg-elevated px-1 py-0.5 rounded text-xs font-mono border border-site-border">
              GET /v1/whoami
            </code>{" "}
            and{" "}
            <code className="bg-site-bg-elevated px-1 py-0.5 rounded text-xs font-mono border border-site-border">
              GET /v1/usage
            </code>{" "}
            to inspect the workspace tied to the current key.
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

          <EndpointSection
            method="POST"
            path="/v1/images"
            id="create-image"
            title="Upload Image"
            description="Upload a PNG, JPEG, WebP, GIF, or AVIF image and receive a stable public URL you can use in HTML, apps, or markdown."
            curlExample={`curl -X POST ${API_BASE}/v1/images \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: image/png" \\
  --data-binary @./screenshot.png`}
            responseExample={`{
  "id": "img12345",
  "url": "${API_BASE}/i/img12345",
  "contentType": "image/png",
  "size": 182734
}`}
            notes="Images are immutable once uploaded. Supported content types: image/png, image/jpeg, image/webp, image/gif, image/avif. Max size matches artifact uploads."
          />

          <EndpointSection
            method="GET"
            path="/v1/images"
            id="list-images"
            title="List Images"
            description="Retrieve your uploaded images and their stable public URLs."
            curlExample={`curl ${API_BASE}/v1/images \\
  -H "Authorization: Bearer your_artifact_api_key"`}
            responseExample={`[
  {
    "id": "img12345",
    "url": "${API_BASE}/i/img12345",
    "contentType": "image/png",
    "size": 182734,
    "createdAt": 1710900000000,
    "updatedAt": 1710900000000
  }
]`}
          />

          <EndpointSection
            method="DELETE"
            path="/v1/images/:id"
            id="delete-image"
            title="Delete Image"
            description="Delete an uploaded image you own. The public image URL will return 404 after deletion."
            curlExample={`curl -X DELETE ${API_BASE}/v1/images/img12345 \\
  -H "Authorization: Bearer your_artifact_api_key"`}
            responseExample={`{
  "id": "img12345",
  "deleted": true
}`}
          />

          <EndpointSection
            method="POST"
            path="/v1/datasets"
            id="create-dataset"
            title="Create Dataset"
            description="Store a reusable workspace dataset as a JSON object or array and receive a stable public .json URL."
            curlExample={`curl -X POST ${API_BASE}/v1/datasets \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "name": "inventory",
    "title": "Inventory",
    "data": {
      "rows": [
        { "sku": "starter", "stock": 12 },
        { "sku": "pro", "stock": 4 }
      ]
    }
  }'`}
            responseExample={`{
  "id": "dat12345",
  "name": "inventory",
  "url": "${API_BASE}/d/ws_123/inventory.json",
  "created": true
}`}
            notes="Dataset names are workspace-unique URL keys and must use lowercase letters, numbers, underscores, or hyphens. Datasets are intended for hosted apps and HTML artifacts to fetch at runtime."
          />

          <EndpointSection
            method="GET"
            path="/v1/datasets"
            id="list-datasets"
            title="List Datasets"
            description="Retrieve your workspace datasets and their stable public JSON URLs."
            curlExample={`curl ${API_BASE}/v1/datasets \\
  -H "Authorization: Bearer your_artifact_api_key"`}
            responseExample={`[
  {
    "id": "dat12345",
    "name": "inventory",
    "title": "Inventory",
    "url": "${API_BASE}/d/ws_123/inventory.json",
    "size": 118,
    "createdAt": 1710900000000,
    "updatedAt": 1710900000000
  }
]`}
          />

          <EndpointSection
            method="PUT"
            path="/v1/datasets/:name"
            id="update-dataset"
            title="Update Dataset"
            description="Replace the JSON payload for an existing dataset. The public URL stays the same."
            curlExample={`curl -X PUT ${API_BASE}/v1/datasets/inventory \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "title": "Inventory",
    "data": {
      "rows": [
        { "sku": "starter", "stock": 10 },
        { "sku": "pro", "stock": 6 }
      ]
    }
  }'`}
            responseExample={`{
  "id": "inventory",
  "name": "inventory",
  "url": "${API_BASE}/d/ws_123/inventory.json",
  "updated": true
}`}
          />

          <EndpointSection
            method="DELETE"
            path="/v1/datasets/:name"
            id="delete-dataset"
            title="Delete Dataset"
            description="Soft-delete a dataset. The public dataset URL will return 404 after deletion."
            curlExample={`curl -X DELETE ${API_BASE}/v1/datasets/inventory \\
  -H "Authorization: Bearer your_artifact_api_key"`}
            responseExample={`{
  "name": "inventory",
  "deleted": true
}`}
          />

          <EndpointSection
            method="GET"
            path="/d/:workspaceId/:name.json"
            id="read-dataset"
            title="Read Dataset"
            description="Read a dataset as public JSON. This endpoint is meant for runtime fetches from hosted apps and HTML artifacts."
            curlExample={`curl ${API_BASE}/d/ws_123/inventory.json`}
            responseExample={`{
  "rows": [
    { "sku": "starter", "stock": 10 },
    { "sku": "pro", "stock": 6 }
  ]
}`}
            notes="Public reads return JSON with permissive CORS headers, so browser code running on hosted apps can fetch datasets directly."
          />
        </div>

        <hr className="border-site-border my-12" />

        <section className="mb-12">
          <h2 className="text-2xl font-bold text-site-text mb-4">
            Using Datasets in Apps and Artifacts
          </h2>
          <p className="text-site-text-muted mb-4">
            Datasets are designed to be written by agents and read at runtime by
            hosted apps or raw HTML artifacts. The public `.json` URL is the
            integration point.
          </p>

          <h3 className="text-lg font-semibold text-site-text mb-3">
            Hosted app example
          </h3>
          <TrackedCodeBlock
            copyText={`const data = await fetch("${API_BASE}/d/ws_123/inventory.json").then((r) => r.json());`}
            eventProperties={{ endpoint: "dataset-runtime", method: "FETCH" }}
          >
            {`const data = await fetch("${API_BASE}/d/ws_123/inventory.json").then((r) => r.json());`}
          </TrackedCodeBlock>

          <h3 className="text-lg font-semibold text-site-text mt-6 mb-3">
            HTML artifact example
          </h3>
          <TrackedCodeBlock
            copyText={`<script>
async function main() {
  const data = await fetch("${API_BASE}/d/ws_123/inventory.json").then((r) => r.json());
  document.getElementById("app").textContent = JSON.stringify(data, null, 2);
}
main();
</script>`}
            eventProperties={{ endpoint: "dataset-artifact", method: "FETCH" }}
          >
            {`<script>
async function main() {
  const data = await fetch("${API_BASE}/d/ws_123/inventory.json").then((r) => r.json());
  document.getElementById("app").textContent = JSON.stringify(data, null, 2);
}
main();
</script>`}
          </TrackedCodeBlock>
        </section>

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

        {/* Multi-Page Apps */}
        <section id="apps-api" className="mb-12 scroll-mt-8">
          <h2 className="text-2xl font-bold text-site-text mb-4">
            Multi-Page Apps
          </h2>
          <p className="text-site-text-muted mb-4">
            Host multi-page applications with routes, layouts, and metadata.
            Apps are defined by a{" "}
            <a
              href="https://json-render.dev/docs/api/next"
              target="_blank"
              rel="noopener noreferrer"
              className="text-site-blue hover:underline"
            >
              NextAppSpec
            </a>{" "}
            and server-side rendered with 36 pre-built{" "}
            <a
              href="https://ui.shadcn.com/"
              target="_blank"
              rel="noopener noreferrer"
            className="text-site-blue hover:underline"
            >
              shadcn/ui
            </a>{" "}
            components (Card, Table, Button, Tabs, etc.).
          </p>

          <p className="text-sm text-site-text-dim mb-6">
            Apps share the free-tier quota with artifacts (3 total active items).
            App specs are stored as JSON (max 512 KB) and rendered via SSR — proper
            metadata and SEO work out of the box. Upload images to{" "}
            <code className="text-xs">/v1/images</code> first, then reference the
            returned URLs directly from app{" "}
            <code className="text-xs">Image</code> components.
          </p>
        </section>

        <div className="space-y-12">
          <EndpointSection
            method="POST"
            path="/v1/apps"
            id="create-app"
            title="Create App"
            description="Create a multi-page app from a NextAppSpec. Each route becomes a server-rendered page."
            curlExample={`curl -X POST ${API_BASE}/v1/apps \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "metadata": { "title": "My App" },
    "routes": {
      "/": {
        "page": {
          "root": "h",
          "elements": {
            "h": { "type": "Heading", "props": { "level": "h1", "text": "Hello" }, "children": [] }
          }
        }
      },
      "/about": {
        "page": {
          "root": "p",
          "elements": {
            "p": { "type": "Text", "props": { "text": "About page", "variant": "body" }, "children": [] }
          }
        }
      }
    }
  }'`}
            responseExample={`{
  "id": "aBcDeFgH",
  "url": "${APP_BASE}/app/aBcDeFgH",
  "routes": ["/", "/about"]
}`}
            notes="Available component types: Card, Stack, Grid, Table, Heading, Text, Image, Badge, Alert, Button, Input, Textarea, Select, Checkbox, Switch, Tabs, Accordion, Dialog, and more. See GET /v1/apps/catalog/components for the full list, including the built-in Slot layout primitive."
          />

          <EndpointSection
            method="GET"
            path="/v1/apps"
            id="list-apps"
            title="List Apps"
            description="List all your active apps with their routes and metadata."
            curlExample={`curl ${API_BASE}/v1/apps \\
  -H "Authorization: Bearer your_artifact_api_key"`}
            responseExample={`[
  {
    "id": "aBcDeFgH",
    "title": "My App",
    "url": "${APP_BASE}/app/aBcDeFgH",
    "routes": ["/", "/about"],
    "createdAt": 1710900000000,
    "updatedAt": 1710900000000
  }
]`}
          />

          <EndpointSection
            method="PUT"
            path="/v1/apps/:id"
            id="update-app"
            title="Update App"
            description="Replace the spec of an existing app. The URL stays the same."
            curlExample={`curl -X PUT ${API_BASE}/v1/apps/aBcDeFgH \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: application/json" \\
  -d '{ "routes": { "/": { "page": { "root": "h", "elements": { "h": { "type": "Heading", "props": { "level": "h1", "text": "Updated" }, "children": [] } } } } } }'`}
            responseExample={`{
  "id": "aBcDeFgH",
  "url": "${APP_BASE}/app/aBcDeFgH",
  "updated": true
}`}
          />

          <EndpointSection
            method="DELETE"
            path="/v1/apps/:id"
            id="delete-app"
            title="Delete App"
            description="Soft-delete an app you own. Frees up a quota slot."
            curlExample={`curl -X DELETE ${API_BASE}/v1/apps/aBcDeFgH \\
  -H "Authorization: Bearer your_artifact_api_key"`}
            responseExample={`{
  "id": "aBcDeFgH",
  "deleted": true
}`}
          />
        </div>

        <hr className="border-site-border my-12" />

        {/* AI Integration — Catalog Endpoints */}
        <section id="catalog-ai" className="mb-12 scroll-mt-8">
          <h2 className="text-2xl font-bold text-site-text mb-4">
            AI Integration — Catalog Endpoints
          </h2>
          <p className="text-site-text-muted mb-6">
            Endpoints to help AI agents generate valid specs. Use the system prompt
            and JSON Schema to integrate with any LLM.
          </p>
          <p className="text-sm text-site-text-dim mb-6">
            Use <code className="text-xs">/v1/catalog/*</code> for single-page artifact specs and{" "}
            <code className="text-xs">/v1/apps/catalog/*</code> for multi-page{" "}
            <code className="text-xs">NextAppSpec</code> generation.
          </p>
        </section>

        <div className="space-y-12">
          <EndpointSection
            method="GET"
            path="/v1/catalog/prompt"
            id="catalog-prompt"
            title="AI System Prompt"
            description="Returns a system prompt describing all available components and the expected JSON spec format. Pass this to your LLM as the system message."
            curlExample={`curl ${API_BASE}/v1/catalog/prompt \\
  -H "Authorization: Bearer your_artifact_api_key"`}
            responseExample={`You are a UI generator that outputs JSON.

OUTPUT FORMAT (JSONL, RFC 6902 JSON Patch):
...

AVAILABLE COMPONENTS:
- div: HTML <div> element
- h1: HTML <h1> element
- p: HTML <p> element
- img: HTML <img> element (self-closing)
...`}
            notes="Response is text/plain. The prompt includes component descriptions, prop schemas, and output format instructions."
          />

          <EndpointSection
            method="GET"
            path="/v1/catalog/schema"
            id="catalog-schema"
            title="JSON Schema"
            description="Returns a JSON Schema for the spec format. Use with structured output APIs (OpenAI, Anthropic, Google)."
            curlExample={`curl "${API_BASE}/v1/catalog/schema?strict=true" \\
  -H "Authorization: Bearer your_artifact_api_key"`}
            responseExample={`{
  "type": "object",
  "properties": {
    "root": { "type": "string" },
    "elements": { "type": "object", "additionalProperties": { ... } }
  },
  "required": ["root", "elements"],
  "additionalProperties": false
}`}
            notes="Add ?strict=true for OpenAI/Anthropic structured output compatibility (additionalProperties: false on all objects)."
          />

          <EndpointSection
            method="GET"
            path="/v1/catalog/components"
            id="catalog-components"
            title="Component List"
            description="Returns all available component types with their metadata."
            curlExample={`curl ${API_BASE}/v1/catalog/components \\
  -H "Authorization: Bearer your_artifact_api_key"`}
            responseExample={`{
  "components": [
    { "type": "div", "isVoid": false },
    { "type": "img", "isVoid": true },
    ...
  ],
  "count": 60
}`}
          />

          <EndpointSection
            method="GET"
            path="/v1/apps/catalog/prompt"
            id="apps-catalog-prompt"
            title="App System Prompt"
            description="Returns a system prompt for generating multi-page NextAppSpec apps with routes, layouts, metadata, and built-in actions like navigate."
            curlExample={`curl ${API_BASE}/v1/apps/catalog/prompt \\
  -H "Authorization: Bearer your_artifact_api_key"`}
            responseExample={`You are a Next.js application generator.

OUTPUT FORMAT (JSONL, RFC 6902 JSON Patch):
...

BUILT-IN ACTIONS:
- setState
- pushState
- removeState
- navigate

RULES:
1. First add /metadata
2. Then add /layouts with Slot
3. Then add /routes
...`}
            notes="Response is text/plain. Use this prompt when asking an LLM to generate a full multi-page app spec instead of a single artifact page."
          />

          <EndpointSection
            method="GET"
            path="/v1/apps/catalog/schema"
            id="apps-catalog-schema"
            title="App JSON Schema"
            description="Returns a JSON Schema for NextAppSpec. Use with structured output APIs when generating multi-page apps."
            curlExample={`curl "${API_BASE}/v1/apps/catalog/schema?strict=true" \\
  -H "Authorization: Bearer your_artifact_api_key"`}
            responseExample={`{
  "type": "object",
  "properties": {
    "metadata": { ... },
    "routes": { "type": "object", "additionalProperties": { ... } },
    "layouts": { "type": "object", "additionalProperties": { ... } },
    "state": { "type": "object" }
  },
  "required": ["routes"],
  "additionalProperties": false
}`}
            notes="Use this instead of /v1/catalog/schema when generating a routed app. Add ?strict=true for structured output compatibility."
          />

          <EndpointSection
            method="GET"
            path="/v1/apps/catalog/components"
            id="apps-catalog-components"
            title="App Component List"
            description="Returns the available app component types for NextAppSpec, including built-in layout primitives."
            curlExample={`curl ${API_BASE}/v1/apps/catalog/components \\
  -H "Authorization: Bearer your_artifact_api_key"`}
            responseExample={`{
  "components": [
    { "type": "Card", "isBuiltIn": false },
    { "type": "Heading", "isBuiltIn": false },
    { "type": "Slot", "isBuiltIn": true }
  ],
  "count": 37
}`}
          />
        </div>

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
