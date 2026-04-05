import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { TrackEventOnMount } from "@/components/TrackEventOnMount";
import { TrackedCodeBlock } from "@/components/TrackedCodeBlock";

export const metadata: Metadata = {
  title: "API Documentation",
  description:
    "Complete REST API reference for my-site.io. Upload images, host raw CSV files, publish HTML artifacts, store reusable JSON datasets, and create routed NextAppSpec apps with stable public URLs.",
  alternates: { canonical: "https://my-site.io/docs" },
};

const API =
  process.env.NEXT_PUBLIC_CONVEX_SITE_URL ??
  "https://YOUR_DEPLOYMENT.convex.site";
const APP = process.env.NEXT_PUBLIC_APP_URL ?? "https://www.my-site.io";

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function Code({ children }: { children: ReactNode }) {
  return (
    <code className="bg-site-bg-elevated px-1 py-0.5 rounded text-xs font-mono border border-site-border">
      {children}
    </code>
  );
}

const METHOD_COLORS: Record<string, string> = {
  POST: "bg-green-900/40 text-site-green border border-green-800/50",
  PUT: "bg-blue-900/40 text-site-blue-bright border border-blue-800/50",
  GET: "bg-purple-900/40 text-purple-400 border border-purple-800/50",
  DELETE: "bg-red-900/40 text-red-400 border border-red-800/50",
};

/* ------------------------------------------------------------------ */
/*  Endpoint data                                                      */
/* ------------------------------------------------------------------ */

type Endpoint = {
  method: string;
  path: string;
  id: string;
  title: string;
  description: string;
  curlExample: string;
  responseExample: string;
  notes?: string;
};

const ARTIFACT_ENDPOINTS: Endpoint[] = [
  {
    method: "POST",
    path: "/v1/artifacts",
    id: "create-artifact",
    title: "Create Artifact",
    description:
      "Upload raw HTML and receive a live public URL. The HTML is stored and immediately accessible.",
    curlExample: `curl -X POST ${API}/v1/artifacts \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: text/html" \\
  -H "X-Artifact-Title: My Page" \\
  -d '<html><body><h1>Hello World</h1></body></html>'`,
    responseExample: `{
  "id": "abc123",
  "url": "${API}/a/abc123"
}`,
    notes:
      "Free tier: max 3 active artifacts with 24-hour expiry. Pro tier: higher limits, no expiry. The X-Artifact-Title header is optional and sets a display name visible in the dashboard.",
  },
  {
    method: "PUT",
    path: "/v1/artifacts/:id",
    id: "update-artifact",
    title: "Update Artifact",
    description:
      "Replace the HTML content of an existing artifact you own. The public URL stays the same.",
    curlExample: `curl -X PUT ${API}/v1/artifacts/abc123 \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: text/html" \\
  -H "X-Artifact-Title: Updated Title" \\
  -d '<html><body><h1>Updated content</h1></body></html>'`,
    responseExample: `{
  "id": "abc123",
  "url": "${API}/a/abc123",
  "updated": true
}`,
  },
  {
    method: "GET",
    path: "/v1/artifacts",
    id: "list-artifacts",
    title: "List Artifacts",
    description:
      "Retrieve a list of all your active artifacts with their metadata.",
    curlExample: `curl ${API}/v1/artifacts \\
  -H "Authorization: Bearer your_artifact_api_key"`,
    responseExample: `[
  {
    "id": "abc123",
    "title": "My Page",
    "url": "${API}/a/abc123",
    "createdAt": 1710900000000,
    "updatedAt": 1710900000000
  }
]`,
    notes:
      "Only returns your own artifacts. Soft-deleted artifacts are excluded.",
  },
  {
    method: "DELETE",
    path: "/v1/artifacts/:id",
    id: "delete-artifact",
    title: "Delete Artifact",
    description:
      "Soft-delete an artifact you own. The public URL will return 404 after deletion.",
    curlExample: `curl -X DELETE ${API}/v1/artifacts/abc123 \\
  -H "Authorization: Bearer your_artifact_api_key"`,
    responseExample: `{
  "id": "abc123",
  "deleted": true
}`,
    notes:
      "Deleting an artifact frees up your quota slot on the free tier.",
  },
];

const IMAGE_ENDPOINTS: Endpoint[] = [
  {
    method: "POST",
    path: "/v1/images",
    id: "create-image",
    title: "Upload Image",
    description:
      "Upload a PNG, JPEG, WebP, GIF, or AVIF image and receive a stable public URL you can use in HTML, apps, or markdown.",
    curlExample: `curl -X POST ${API}/v1/images \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: image/png" \\
  --data-binary @./screenshot.png`,
    responseExample: `{
  "id": "img12345",
  "url": "${API}/i/img12345",
  "contentType": "image/png",
  "size": 182734
}`,
    notes:
      "Images are immutable once uploaded. Supported content types: image/png, image/jpeg, image/webp, image/gif, image/avif. Max size matches artifact uploads.",
  },
  {
    method: "GET",
    path: "/v1/images",
    id: "list-images",
    title: "List Images",
    description:
      "Retrieve your uploaded images and their stable public URLs.",
    curlExample: `curl ${API}/v1/images \\
  -H "Authorization: Bearer your_artifact_api_key"`,
    responseExample: `[
  {
    "id": "img12345",
    "url": "${API}/i/img12345",
    "contentType": "image/png",
    "size": 182734,
    "createdAt": 1710900000000,
    "updatedAt": 1710900000000
  }
]`,
  },
  {
    method: "DELETE",
    path: "/v1/images/:id",
    id: "delete-image",
    title: "Delete Image",
    description:
      "Delete an uploaded image you own. The public image URL will return 404 after deletion.",
    curlExample: `curl -X DELETE ${API}/v1/images/img12345 \\
  -H "Authorization: Bearer your_artifact_api_key"`,
    responseExample: `{
  "id": "img12345",
  "deleted": true
}`,
  },
];

const CSV_FILE_ENDPOINTS: Endpoint[] = [
  {
    method: "POST",
    path: "/v1/csv-files",
    id: "create-csv-file",
    title: "Create CSV File",
    description:
      "Store a raw CSV payload exactly as sent and receive a stable public CSV URL.",
    curlExample: `curl -X POST ${API}/v1/csv-files \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: text/csv" \\
  -H "X-CSV-Title: Inventory Export" \\
  --data-binary $'sku,stock\\nstarter,12\\npro,4\\n'`,
    responseExample: `{
  "id": "csv12345",
  "url": "${API}/c/csv12345",
  "contentType": "text/csv",
  "size": 28
}`,
    notes:
      "CSV files are opaque text in v1. They are ideal when browser code or spreadsheet tooling expects flat rows instead of JSON.",
  },
  {
    method: "GET",
    path: "/v1/csv-files",
    id: "list-csv-files",
    title: "List CSV Files",
    description:
      "Retrieve your hosted CSV files and their stable public URLs.",
    curlExample: `curl ${API}/v1/csv-files \\
  -H "Authorization: Bearer your_artifact_api_key"`,
    responseExample: `[
  {
    "id": "csv12345",
    "title": "Inventory Export",
    "url": "${API}/c/csv12345",
    "contentType": "text/csv",
    "size": 28,
    "createdAt": 1710900000000,
    "updatedAt": 1710900000000
  }
]`,
  },
  {
    method: "PUT",
    path: "/v1/csv-files/:id",
    id: "update-csv-file",
    title: "Update CSV File",
    description:
      "Replace the raw CSV contents for an existing file. The public URL stays the same.",
    curlExample: `curl -X PUT ${API}/v1/csv-files/csv12345 \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: text/csv" \\
  -H "X-CSV-Title: Inventory Export v2" \\
  --data-binary $'sku,stock\\nstarter,10\\npro,6\\n'`,
    responseExample: `{
  "id": "csv12345",
  "url": "${API}/c/csv12345",
  "contentType": "text/csv",
  "size": 28,
  "updated": true
}`,
  },
  {
    method: "DELETE",
    path: "/v1/csv-files/:id",
    id: "delete-csv-file",
    title: "Delete CSV File",
    description:
      "Soft-delete a CSV file. The public CSV URL will return 404 after deletion.",
    curlExample: `curl -X DELETE ${API}/v1/csv-files/csv12345 \\
  -H "Authorization: Bearer your_artifact_api_key"`,
    responseExample: `{
  "id": "csv12345",
  "deleted": true
}`,
  },
  {
    method: "GET",
    path: "/c/:id",
    id: "read-csv-file",
    title: "Read CSV File",
    description:
      "Read a hosted CSV file as public text/csv. This endpoint is meant for runtime fetches from hosted apps and HTML artifacts.",
    curlExample: `curl ${API}/c/csv12345`,
    responseExample: `sku,stock
starter,10
pro,6`,
    notes:
      "Public reads return text/csv with permissive CORS headers, so browser code running on hosted apps can fetch CSV text directly.",
  },
];

const DATASET_ENDPOINTS: Endpoint[] = [
  {
    method: "POST",
    path: "/v1/datasets",
    id: "create-dataset",
    title: "Create Dataset",
    description:
      "Store a reusable workspace dataset as a JSON object or array and receive a stable public .json URL.",
    curlExample: `curl -X POST ${API}/v1/datasets \\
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
  }'`,
    responseExample: `{
  "id": "dat12345",
  "name": "inventory",
  "url": "${API}/d/ws_123/inventory.json",
  "created": true
}`,
    notes:
      "Dataset names are workspace-unique URL keys and must use lowercase letters, numbers, underscores, or hyphens. Datasets are intended for hosted apps and HTML artifacts to fetch at runtime.",
  },
  {
    method: "GET",
    path: "/v1/datasets",
    id: "list-datasets",
    title: "List Datasets",
    description:
      "Retrieve your workspace datasets and their stable public JSON URLs.",
    curlExample: `curl ${API}/v1/datasets \\
  -H "Authorization: Bearer your_artifact_api_key"`,
    responseExample: `[
  {
    "id": "dat12345",
    "name": "inventory",
    "title": "Inventory",
    "url": "${API}/d/ws_123/inventory.json",
    "size": 118,
    "createdAt": 1710900000000,
    "updatedAt": 1710900000000
  }
]`,
  },
  {
    method: "PUT",
    path: "/v1/datasets/:name",
    id: "update-dataset",
    title: "Update Dataset",
    description:
      "Replace the JSON payload for an existing dataset. The public URL stays the same.",
    curlExample: `curl -X PUT ${API}/v1/datasets/inventory \\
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
  }'`,
    responseExample: `{
  "id": "inventory",
  "name": "inventory",
  "url": "${API}/d/ws_123/inventory.json",
  "updated": true
}`,
  },
  {
    method: "DELETE",
    path: "/v1/datasets/:name",
    id: "delete-dataset",
    title: "Delete Dataset",
    description:
      "Soft-delete a dataset. The public dataset URL will return 404 after deletion.",
    curlExample: `curl -X DELETE ${API}/v1/datasets/inventory \\
  -H "Authorization: Bearer your_artifact_api_key"`,
    responseExample: `{
  "name": "inventory",
  "deleted": true
}`,
  },
  {
    method: "GET",
    path: "/d/:workspaceId/:name.json",
    id: "read-dataset",
    title: "Read Dataset",
    description:
      "Read a dataset as public JSON. This endpoint is meant for runtime fetches from hosted apps and HTML artifacts.",
    curlExample: `curl ${API}/d/ws_123/inventory.json`,
    responseExample: `{
  "rows": [
    { "sku": "starter", "stock": 10 },
    { "sku": "pro", "stock": 6 }
  ]
}`,
    notes:
      "Public reads return JSON with permissive CORS headers, so browser code running on hosted apps can fetch datasets directly.",
  },
];

const APP_ENDPOINTS: Endpoint[] = [
  {
    method: "POST",
    path: "/v1/apps",
    id: "create-app",
    title: "Create App",
    description:
      "Create a multi-page app from a NextAppSpec. Each route becomes a server-rendered page.",
    curlExample: `curl -X POST ${API}/v1/apps \\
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
  }'`,
    responseExample: `{
  "id": "aBcDeFgH",
  "url": "${APP}/app/aBcDeFgH",
  "routes": ["/", "/about"]
}`,
    notes:
      "Available component types: Card, Stack, Grid, Table, Heading, Text, Image, Badge, Alert, Button, Input, Textarea, Select, Checkbox, Switch, Tabs, Accordion, Dialog, and more. See GET /v1/apps/catalog/components for the full list, including the built-in Slot layout primitive.",
  },
  {
    method: "GET",
    path: "/v1/apps",
    id: "list-apps",
    title: "List Apps",
    description:
      "List all your active apps with their routes and metadata.",
    curlExample: `curl ${API}/v1/apps \\
  -H "Authorization: Bearer your_artifact_api_key"`,
    responseExample: `[
  {
    "id": "aBcDeFgH",
    "title": "My App",
    "url": "${APP}/app/aBcDeFgH",
    "routes": ["/", "/about"],
    "createdAt": 1710900000000,
    "updatedAt": 1710900000000
  }
]`,
  },
  {
    method: "PUT",
    path: "/v1/apps/:id",
    id: "update-app",
    title: "Update App",
    description:
      "Replace the spec of an existing app. The URL stays the same.",
    curlExample: `curl -X PUT ${API}/v1/apps/aBcDeFgH \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: application/json" \\
  -d '{ "routes": { "/": { "page": { "root": "h", "elements": { "h": { "type": "Heading", "props": { "level": "h1", "text": "Updated" }, "children": [] } } } } } }'`,
    responseExample: `{
  "id": "aBcDeFgH",
  "url": "${APP}/app/aBcDeFgH",
  "updated": true
}`,
  },
  {
    method: "DELETE",
    path: "/v1/apps/:id",
    id: "delete-app",
    title: "Delete App",
    description: "Soft-delete an app you own. Frees up a quota slot.",
    curlExample: `curl -X DELETE ${API}/v1/apps/aBcDeFgH \\
  -H "Authorization: Bearer your_artifact_api_key"`,
    responseExample: `{
  "id": "aBcDeFgH",
  "deleted": true
}`,
  },
];

const CATALOG_ENDPOINTS: Endpoint[] = [
  {
    method: "GET",
    path: "/v1/catalog/prompt",
    id: "catalog-prompt",
    title: "AI System Prompt",
    description:
      "Returns a system prompt describing all available components and the expected JSON spec format. Pass this to your LLM as the system message.",
    curlExample: `curl ${API}/v1/catalog/prompt \\
  -H "Authorization: Bearer your_artifact_api_key"`,
    responseExample: `You are a UI generator that outputs JSON.

OUTPUT FORMAT (JSONL, RFC 6902 JSON Patch):
...

AVAILABLE COMPONENTS:
- div: HTML <div> element
- h1: HTML <h1> element
- p: HTML <p> element
- img: HTML <img> element (self-closing)
...`,
    notes:
      "Response is text/plain. The prompt includes component descriptions, prop schemas, and output format instructions.",
  },
  {
    method: "GET",
    path: "/v1/catalog/schema",
    id: "catalog-schema",
    title: "JSON Schema",
    description:
      "Returns a JSON Schema for the spec format. Use with structured output APIs (OpenAI, Anthropic, Google).",
    curlExample: `curl "${API}/v1/catalog/schema?strict=true" \\
  -H "Authorization: Bearer your_artifact_api_key"`,
    responseExample: `{
  "type": "object",
  "properties": {
    "root": { "type": "string" },
    "elements": { "type": "object", "additionalProperties": { ... } }
  },
  "required": ["root", "elements"],
  "additionalProperties": false
}`,
    notes:
      "Add ?strict=true for OpenAI/Anthropic structured output compatibility (additionalProperties: false on all objects).",
  },
  {
    method: "GET",
    path: "/v1/catalog/components",
    id: "catalog-components",
    title: "Component List",
    description:
      "Returns all available component types with their metadata.",
    curlExample: `curl ${API}/v1/catalog/components \\
  -H "Authorization: Bearer your_artifact_api_key"`,
    responseExample: `{
  "components": [
    { "type": "div", "isVoid": false },
    { "type": "img", "isVoid": true },
    ...
  ],
  "count": 60
}`,
  },
  {
    method: "GET",
    path: "/v1/apps/catalog/prompt",
    id: "apps-catalog-prompt",
    title: "App System Prompt",
    description:
      "Returns a system prompt for generating multi-page NextAppSpec apps with routes, layouts, metadata, and built-in actions like navigate.",
    curlExample: `curl ${API}/v1/apps/catalog/prompt \\
  -H "Authorization: Bearer your_artifact_api_key"`,
    responseExample: `You are a Next.js application generator.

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
...`,
    notes:
      "Response is text/plain. Use this prompt when asking an LLM to generate a full multi-page app spec instead of a single artifact page.",
  },
  {
    method: "GET",
    path: "/v1/apps/catalog/schema",
    id: "apps-catalog-schema",
    title: "App JSON Schema",
    description:
      "Returns a JSON Schema for NextAppSpec. Use with structured output APIs when generating multi-page apps.",
    curlExample: `curl "${API}/v1/apps/catalog/schema?strict=true" \\
  -H "Authorization: Bearer your_artifact_api_key"`,
    responseExample: `{
  "type": "object",
  "properties": {
    "metadata": { ... },
    "routes": { "type": "object", "additionalProperties": { ... } },
    "layouts": { "type": "object", "additionalProperties": { ... } },
    "state": { "type": "object" }
  },
  "required": ["routes"],
  "additionalProperties": false
}`,
    notes:
      "Use this instead of /v1/catalog/schema when generating a routed app. Add ?strict=true for structured output compatibility.",
  },
  {
    method: "GET",
    path: "/v1/apps/catalog/components",
    id: "apps-catalog-components",
    title: "App Component List",
    description:
      "Returns the available app component types for NextAppSpec, including built-in layout primitives.",
    curlExample: `curl ${API}/v1/apps/catalog/components \\
  -H "Authorization: Bearer your_artifact_api_key"`,
    responseExample: `{
  "components": [
    { "type": "Card", "isBuiltIn": false },
    { "type": "Heading", "isBuiltIn": false },
    { "type": "Slot", "isBuiltIn": true }
  ],
  "count": 37
}`,
  },
];

/* ------------------------------------------------------------------ */
/*  Table of Contents                                                  */
/* ------------------------------------------------------------------ */

type TocGroup = {
  id: string;
  label: string;
  endpoints?: Endpoint[];
};

const TOC_GROUPS: TocGroup[] = [
  { id: "authentication", label: "Authentication" },
  { id: "skill-reference", label: "Skill Reference (for Agents)" },
  { id: "artifacts", label: "Artifacts", endpoints: ARTIFACT_ENDPOINTS },
  { id: "images", label: "Images", endpoints: IMAGE_ENDPOINTS },
  { id: "csv-files", label: "CSV Files", endpoints: CSV_FILE_ENDPOINTS },
  { id: "datasets", label: "Datasets", endpoints: DATASET_ENDPOINTS },
  { id: "json-render", label: "JSON Render — Structured Input" },
  { id: "apps-api", label: "Multi-Page Apps", endpoints: APP_ENDPOINTS },
  {
    id: "catalog-ai",
    label: "AI Integration — Catalog",
    endpoints: CATALOG_ENDPOINTS,
  },
  { id: "error-responses", label: "Error Responses" },
];

/* ------------------------------------------------------------------ */
/*  Components                                                         */
/* ------------------------------------------------------------------ */

function EndpointSection({ method, path, id, title, description, curlExample, responseExample, notes }: Endpoint) {
  return (
    <section id={id} className="scroll-mt-8">
      <div className="flex items-center gap-3 mb-3">
        <span
          className={`text-xs font-bold px-2 py-1 rounded ${METHOD_COLORS[method] ?? "bg-site-bg-elevated text-site-text-muted"}`}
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

      {notes && <p className="text-sm text-site-text-dim mt-3">{notes}</p>}
    </section>
  );
}

function EndpointGroup({
  id,
  label,
  children,
  endpoints,
}: {
  id: string;
  label: string;
  children?: ReactNode;
  endpoints: Endpoint[];
}) {
  return (
    <section id={id} className="mb-12 scroll-mt-8">
      <h2 className="text-2xl font-bold text-site-text mb-2">{label}</h2>
      {children}
      <div className="mt-6 space-y-8 border-l-2 border-site-border pl-6">
        {endpoints.map((ep) => (
          <EndpointSection key={ep.id} {...ep} />
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */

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
          raw CSV files, store reusable datasets, and create routed apps via the my-site.io REST API.
        </p>

        {/* Table of Contents */}
        <nav className="mb-12 p-4 bg-site-bg-elevated rounded-lg border border-site-border">
          <h2 className="text-sm font-semibold text-site-text-dim mb-3">
            On This Page
          </h2>
          <ul className="space-y-2 text-sm">
            {TOC_GROUPS.map(({ id, label, endpoints }) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  className="text-site-blue hover:text-site-blue-bright hover:underline font-medium"
                >
                  {label}
                </a>
                {endpoints && endpoints.length > 0 && (
                  <ul className="ml-4 mt-1 space-y-0.5">
                    {endpoints.map((ep) => (
                      <li key={ep.id} className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-bold px-1 py-px rounded leading-tight ${METHOD_COLORS[ep.method] ?? ""}`}
                        >
                          {ep.method}
                        </span>
                        <a
                          href={`#${ep.id}`}
                          className="text-site-text-muted hover:text-site-blue-bright hover:underline text-xs"
                        >
                          {ep.path}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </nav>

        {/* Authentication */}
        <section id="authentication" className="mb-12 scroll-mt-8">
          <h2 className="text-2xl font-bold text-site-text mb-4">
            Authentication
          </h2>
          <p className="text-site-text-muted mb-4">
            All API requests require a Bearer token in the{" "}
            <Code>Authorization</Code> header. You can either bootstrap a
            sandbox workspace programmatically or sign in and manage a claimed
            workspace from the dashboard:
          </p>
          <ol className="list-decimal pl-6 text-site-text-muted space-y-2 mb-6">
            <li>
              Agent-first path: call <Code>POST /v1/workspaces</Code> to get an
              unclaimed workspace key and claim URL instantly.
            </li>
            <li>
              Human-claim path: visit the claim URL and sign in with GitHub to
              unlock claimed-workspace capabilities such as apps.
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
              <strong className="text-site-text">once</strong>, so copy it and
              store it securely.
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
            copyText="Authorization: Bearer your_artifact_api_key"
            eventProperties={{ endpoint: "authentication", method: "AUTH" }}
          >
            Authorization: Bearer your_artifact_api_key
          </TrackedCodeBlock>
          <p className="text-sm text-site-text-dim mt-3">
            API keys are prefixed with <Code>artifact_</Code> and should be kept
            secret. Use <Code>GET /v1/whoami</Code> and{" "}
            <Code>GET /v1/usage</Code> to inspect the workspace tied to the
            current key.
          </p>
        </section>

        <hr className="border-site-border mb-12" />

        {/* Skill Reference */}
        <section id="skill-reference" className="mb-12 scroll-mt-8">
          <h2 className="text-2xl font-bold text-site-text mb-4">
            Skill Reference (for Agents)
          </h2>
          <p className="text-site-text-muted mb-4">
            Fetch the complete API reference as plain text — designed to be
            included in an AI agent&apos;s system prompt or tool context. No
            authentication required.
          </p>
          <TrackedCodeBlock
            copyText={`curl ${APP}/skill.md`}
            eventProperties={{ endpoint: "/skill.md", method: "GET" }}
          >
            {`curl ${APP}/skill.md`}
          </TrackedCodeBlock>
          <p className="text-sm text-site-text-dim mt-3">
            Returns <Code>text/plain</Code> covering workspace bootstrap,
            all endpoints, catalog integration, limits, and a typical agent
            workflow. Give this to your agent so it knows everything it can do.
          </p>
        </section>

        <hr className="border-site-border mb-12" />

        {/* Optional Client Headers */}
        <section className="mb-12 scroll-mt-8">
          <h2 className="text-2xl font-bold text-site-text mb-4">
            Optional Client Headers
          </h2>
          <p className="text-site-text-muted mb-4">
            Agent and SDK callers can send lightweight client metadata for better
            analytics and debugging. These headers are optional and do not affect
            authentication or response shape.
          </p>
          <TrackedCodeBlock
            copyText={`X-Artifact-Title: My Dashboard\nX-Client-Name: codex-cli\nX-Client-Version: 1.2.3\nX-Run-Id: run_abc123`}
            eventProperties={{ endpoint: "client_headers", method: "HEADER" }}
          >
            {`X-Artifact-Title: My Dashboard
X-Client-Name: codex-cli
X-Client-Version: 1.2.3
X-Run-Id: run_abc123`}
          </TrackedCodeBlock>
          <p className="text-sm text-site-text-dim mt-3">
            <Code>X-Artifact-Title</Code> sets a display name for the artifact
            shown in your dashboard. Supported on POST and PUT.
          </p>
          <p className="text-sm text-site-text-dim mt-2">
            <Code>X-CSV-Title</Code> sets a display name for hosted CSV files
            on POST and PUT.
          </p>
        </section>

        <hr className="border-site-border mb-12" />

        {/* Endpoints */}
        <EndpointGroup id="artifacts" label="Artifacts" endpoints={ARTIFACT_ENDPOINTS} />
        <EndpointGroup id="images" label="Images" endpoints={IMAGE_ENDPOINTS} />
        <EndpointGroup id="csv-files" label="CSV Files" endpoints={CSV_FILE_ENDPOINTS} />
        <EndpointGroup id="datasets" label="Datasets" endpoints={DATASET_ENDPOINTS} />

        <hr className="border-site-border my-12" />

        {/* Using CSV Files */}
        <section className="mb-12">
          <h2 className="text-2xl font-bold text-site-text mb-4">
            Using CSV Files in Apps and Artifacts
          </h2>
          <p className="text-site-text-muted mb-4">
            CSV files are designed for flat table data that should stay in raw{" "}
            <code className="text-sm">text/csv</code> form. Browser code can
            fetch the public URL and parse the text however it likes.
          </p>

          <TrackedCodeBlock
            copyText={`const csv = await fetch("${API}/c/csv12345").then((r) => r.text());`}
            eventProperties={{ endpoint: "csv-runtime", method: "FETCH" }}
          >
            {`const csv = await fetch("${API}/c/csv12345").then((r) => r.text());`}
          </TrackedCodeBlock>

          <TrackedCodeBlock
            copyText={`<script>
async function main() {
  const csv = await fetch("${API}/c/csv12345").then((r) => r.text());
  document.getElementById("app").textContent = csv;
}
main();
</script>`}
            eventProperties={{ endpoint: "csv-artifact", method: "FETCH" }}
          >
            {`<script>
async function main() {
  const csv = await fetch("${API}/c/csv12345").then((r) => r.text());
  document.getElementById("app").textContent = csv;
}
main();
</script>`}
          </TrackedCodeBlock>
        </section>

        <hr className="border-site-border my-12" />

        {/* Using Datasets */}
        <section className="mb-12">
          <h2 className="text-2xl font-bold text-site-text mb-4">
            Using Datasets in Apps and Artifacts
          </h2>
          <p className="text-site-text-muted mb-4">
            Datasets are designed to be written by agents and read at runtime by
            hosted apps or raw HTML artifacts. The public{" "}
            <code className="text-sm">.json</code> URL is the integration point.
          </p>

          <h3 className="text-lg font-semibold text-site-text mb-3">
            Hosted app example
          </h3>
          <TrackedCodeBlock
            copyText={`const data = await fetch("${API}/d/ws_123/inventory.json").then((r) => r.json());`}
            eventProperties={{ endpoint: "dataset-runtime", method: "FETCH" }}
          >
            {`const data = await fetch("${API}/d/ws_123/inventory.json").then((r) => r.json());`}
          </TrackedCodeBlock>

          <h3 className="text-lg font-semibold text-site-text mt-6 mb-3">
            HTML artifact example
          </h3>
          <TrackedCodeBlock
            copyText={`<script>
async function main() {
  const data = await fetch("${API}/d/ws_123/inventory.json").then((r) => r.json());
  document.getElementById("app").textContent = JSON.stringify(data, null, 2);
}
main();
</script>`}
            eventProperties={{ endpoint: "dataset-artifact", method: "FETCH" }}
          >
            {`<script>
async function main() {
  const data = await fetch("${API}/d/ws_123/inventory.json").then((r) => r.json());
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
                  {["Field", "Type", "Description"].map((h) => (
                    <th
                      key={h}
                      className="text-left px-4 py-3 font-semibold text-site-text-dim border-b border-site-border"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-site-border">
                {[
                  ["type", "string", "HTML tag name or catalog component name"],
                  [
                    "props",
                    "object?",
                    <>
                      HTML attributes or component props.{" "}
                      <code className="text-xs">style</code> accepts objects
                      (camelCase → kebab-case)
                    </>,
                  ],
                  [
                    "children",
                    "string[]?",
                    <>
                      IDs of child elements. Takes precedence over{" "}
                      <code className="text-xs">text</code>
                    </>,
                  ],
                  [
                    "text",
                    "string?",
                    "Text content (HTML-escaped automatically)",
                  ],
                ].map(([field, type, desc]) => (
                  <tr key={String(field)}>
                    <td className="px-4 py-3 font-mono text-xs">{field}</td>
                    <td className="px-4 py-3 text-site-text-muted">{type}</td>
                    <td className="px-4 py-3 text-site-text-dim">{desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h4 className="text-sm font-semibold text-site-text-dim mt-6 mb-2">
            Example: Create with JSON
          </h4>
          <TrackedCodeBlock
            copyText={`curl -X POST ${API}/v1/artifacts \\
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
            {`curl -X POST ${API}/v1/artifacts \\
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
            <code className="text-xs">object</code> tags are blocked. Event
            handler attributes (<code className="text-xs">onclick</code>, etc.)
            and <code className="text-xs">javascript:</code> URLs are rejected.
            Max 500 elements, 50 levels of nesting.
          </p>
        </section>

        <hr className="border-site-border my-12" />

        {/* Multi-Page Apps */}
        <EndpointGroup
          id="apps-api"
          label="Multi-Page Apps"
          endpoints={APP_ENDPOINTS}
        >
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
          <p className="text-sm text-site-text-dim">
            Apps share the free-tier quota with artifacts (3 total active items).
            App specs are stored as JSON (max 512 KB) and rendered via SSR —
            proper metadata and SEO work out of the box. Upload images to{" "}
            <Code>/v1/images</Code> first, then reference the returned URLs
            directly from app <Code>Image</Code> components.
          </p>
        </EndpointGroup>

        {/* AI Integration — Catalog Endpoints */}
        <EndpointGroup
          id="catalog-ai"
          label="AI Integration — Catalog"
          endpoints={CATALOG_ENDPOINTS}
        >
          <p className="text-site-text-muted mb-4">
            Endpoints to help AI agents generate valid specs. Use the system
            prompt and JSON Schema to integrate with any LLM.
          </p>
          <p className="text-sm text-site-text-dim">
            Use <Code>/v1/catalog/*</Code> for single-page artifact specs and{" "}
            <Code>/v1/apps/catalog/*</Code> for multi-page{" "}
            <Code>NextAppSpec</Code> generation.
          </p>
        </EndpointGroup>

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
                  {["Status Code", "Meaning", "When It Happens"].map((h) => (
                    <th
                      key={h}
                      className="text-left px-4 py-3 font-semibold text-site-text-dim border-b border-site-border"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-site-border">
                {(
                  [
                    [
                      "401",
                      "bg-red-900/30 text-red-400",
                      "Unauthorized",
                      <>
                        Missing, invalid, or malformed{" "}
                        <Code>Authorization</Code> header.
                      </>,
                    ],
                    [
                      "402",
                      "bg-yellow-900/30 text-yellow-400",
                      "Payment Required",
                      "Free tier artifact limit reached. Upgrade to Pro for more artifacts.",
                    ],
                    [
                      "413",
                      "bg-orange-900/30 text-orange-400",
                      "Payload Too Large",
                      "HTML body exceeds the maximum size limit (5 MB).",
                    ],
                    [
                      "415",
                      "bg-orange-900/30 text-orange-400",
                      "Unsupported Media Type",
                      <>
                        <Code>Content-Type</Code> is not{" "}
                        <Code>text/html</Code> or{" "}
                        <Code>application/json</Code>.
                      </>,
                    ],
                    [
                      "429",
                      "bg-red-900/30 text-red-400",
                      "Too Many Requests",
                      <>
                        Per-API-key rate limit exceeded. Check the{" "}
                        <Code>Retry-After</Code> header for when to retry.
                      </>,
                    ],
                  ] as [string, string, string, ReactNode][]
                ).map(([code, colorClass, meaning, when]) => (
                  <tr key={code}>
                    <td className="px-4 py-3">
                      <code
                        className={`${colorClass} px-1.5 py-0.5 rounded font-mono text-xs`}
                      >
                        {code}
                      </code>
                    </td>
                    <td className="px-4 py-3 text-site-text-muted">
                      {meaning}
                    </td>
                    <td className="px-4 py-3 text-site-text-dim">{when}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3 className="text-base font-semibold text-site-text-dim mt-6 mb-2">
            Example Error Response
          </h3>
          <TrackedCodeBlock
            copyText={`{\n  "error": "Unauthorized"\n}`}
            eventProperties={{ endpoint: "error_responses", method: "JSON" }}
          >
            {`{
  "error": "Unauthorized"
}`}
          </TrackedCodeBlock>
        </section>

        {/* Acceptable Use Policy */}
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
