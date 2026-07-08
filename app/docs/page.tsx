import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { TrackEventOnMount } from "@/components/TrackEventOnMount";
import { TrackedCodeBlock } from "@/components/TrackedCodeBlock";
import { APP_ORIGIN, SITE_LABEL } from "@/lib/site";

export const metadata: Metadata = {
  title: "API Documentation",
  description:
    `Complete REST API reference for ${SITE_LABEL}. Upload images, host raw CSV files, publish HTML artifacts, store reusable JSON datasets, and create routed NextAppSpec apps with stable public URLs.`,
  alternates: { canonical: `${APP_ORIGIN}/docs` },
};

const API = "https://<your-deployment>.convex.site";
const APP = APP_ORIGIN;

/* ──────────────────────────────────────────────────────────────
   Inline helpers
   ────────────────────────────────────────────────────────────── */

function Code({ children }: { children: ReactNode }) {
  return (
    <code className="bg-surface-2 px-1.5 py-0.5 font-mono text-[12.5px] border border-rule text-ink">
      {children}
    </code>
  );
}

const METHOD_COLOR: Record<string, string> = {
  POST: "text-signal",
  PUT: "text-info",
  GET: "text-graphite-strong",
  DELETE: "text-error",
};

function MethodTag({ method, size = "md" }: { method: string; size?: "sm" | "md" }) {
  const base =
    "inline-block font-mono uppercase tracking-meta font-semibold border border-rule";
  const sizing = size === "sm" ? "text-[10px] px-1.5 py-0.5" : "text-[11px] px-2 py-0.5";
  return (
    <span className={`${base} ${sizing} ${METHOD_COLOR[method] ?? "text-graphite"}`}>
      {method}
    </span>
  );
}

/* ──────────────────────────────────────────────────────────────
   Endpoint data (unchanged)
   ────────────────────────────────────────────────────────────── */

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
    title: "Create artifact",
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
    title: "Update artifact",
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
    title: "List artifacts",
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
    title: "Delete artifact",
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
    title: "Upload image",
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
    title: "List images",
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
    title: "Delete image",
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
    title: "Create CSV file",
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
    title: "List CSV files",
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
    title: "Update CSV file",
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
    title: "Delete CSV file",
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
    title: "Read CSV file",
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
    title: "Create dataset",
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
    title: "List datasets",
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
    title: "Update dataset",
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
    title: "Delete dataset",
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
    title: "Read dataset",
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
    title: "Create app",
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
    title: "List apps",
    description: "List all your active apps with their routes and metadata.",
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
    title: "Update app",
    description: "Replace the spec of an existing app. The URL stays the same.",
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
    title: "Delete app",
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
    title: "AI system prompt",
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
    title: "JSON schema",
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
    title: "Component list",
    description: "Returns all available component types with their metadata.",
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
    title: "App system prompt",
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
    title: "App JSON schema",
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
    title: "App component list",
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

/* ──────────────────────────────────────────────────────────────
   Table of Contents
   ────────────────────────────────────────────────────────────── */

type TocGroup = {
  id: string;
  n: string;
  label: string;
  endpoints?: Endpoint[];
};

const TOC_GROUPS: TocGroup[] = [
  { id: "authentication", n: "01", label: "Authentication" },
  { id: "skill-reference", n: "02", label: "Skill reference (for agents)" },
  { id: "client-headers", n: "03", label: "Optional client headers" },
  { id: "artifacts", n: "04", label: "Artifacts", endpoints: ARTIFACT_ENDPOINTS },
  { id: "images", n: "05", label: "Images", endpoints: IMAGE_ENDPOINTS },
  { id: "csv-files", n: "06", label: "CSV files", endpoints: CSV_FILE_ENDPOINTS },
  { id: "datasets", n: "07", label: "Datasets", endpoints: DATASET_ENDPOINTS },
  { id: "json-render", n: "08", label: "JSON render — structured input" },
  { id: "apps-api", n: "09", label: "Multi-page apps", endpoints: APP_ENDPOINTS },
  { id: "catalog-ai", n: "10", label: "AI integration — catalog", endpoints: CATALOG_ENDPOINTS },
  { id: "error-responses", n: "11", label: "Error responses" },
];

/* ──────────────────────────────────────────────────────────────
   Presentational components
   ────────────────────────────────────────────────────────────── */

function SectionHeading({
  id,
  n,
  label,
}: {
  id: string;
  n: string;
  label: string;
}) {
  return (
    <header id={id} className="scroll-mt-20 mb-6">
      <div className="text-meta mb-3">§ {n}</div>
      <h2 className="font-display text-[clamp(28px,4vw,40px)] font-extrabold uppercase tracking-tight leading-tight">
        {label}.
      </h2>
    </header>
  );
}

function EndpointSection({
  method,
  path,
  id,
  title,
  description,
  curlExample,
  responseExample,
  notes,
}: Endpoint) {
  return (
    <section id={id} className="scroll-mt-20 border-t border-rule pt-8 mt-8 first:mt-0 first:pt-0 first:border-t-0">
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <MethodTag method={method} />
        <code className="font-mono text-[15px] text-ink">{path}</code>
      </div>
      <h3 className="font-display text-[20px] font-extrabold uppercase tracking-tight mb-3">
        {title}
      </h3>
      <p className="text-graphite-strong leading-relaxed mb-5 text-[15px]">
        {description}
      </p>

      <div className="text-meta mb-2">Example request</div>
      <TrackedCodeBlock
        copyText={curlExample}
        eventProperties={{ endpoint: path, method }}
        label={`${method} ${path}`}
      >
        {curlExample}
      </TrackedCodeBlock>

      <div className="text-meta mt-5 mb-2">Example response</div>
      <TrackedCodeBlock
        copyText={responseExample}
        eventProperties={{ endpoint: path, method, kind: "response" }}
        label="json response"
      >
        {responseExample}
      </TrackedCodeBlock>

      {notes && (
        <p className="text-[13.5px] text-graphite mt-4 leading-relaxed">
          {notes}
        </p>
      )}
    </section>
  );
}

function EndpointGroup({
  id,
  n,
  label,
  children,
  endpoints,
}: {
  id: string;
  n: string;
  label: string;
  children?: ReactNode;
  endpoints: Endpoint[];
}) {
  return (
    <section className="mb-20">
      <SectionHeading id={id} n={n} label={label} />
      {children}
      <div className="mt-8">
        {endpoints.map((ep) => (
          <EndpointSection key={ep.id} {...ep} />
        ))}
      </div>
    </section>
  );
}

/* ──────────────────────────────────────────────────────────────
   Page
   ────────────────────────────────────────────────────────────── */

export default function DocsPage() {
  return (
    <>
      <PageHeader />
      <TrackEventOnMount
        event="docs_quickstart_started"
        properties={{ source_surface: "docs" }}
      />

      <main className="max-w-4xl mx-auto px-6 py-12 md:py-16">
        {/* Metadata strip */}
        <div className="flex flex-wrap gap-x-8 gap-y-2 text-meta mb-10">
          <span>
            Document <span className="text-ink ml-1.5">API Reference</span>
          </span>
          <span>
            Version <span className="text-ink ml-1.5">v1</span>
          </span>
          <span>
            Auth <span className="text-ink ml-1.5">Bearer · API key</span>
          </span>
        </div>

        <h1 className="display-hero text-[clamp(48px,8vw,96px)] mb-6">
          API<br />reference.
        </h1>
        <p className="text-graphite-strong text-[17px] leading-relaxed max-w-[60ch] mb-14">
          Everything you need to upload images, publish HTML artifacts, host raw
          CSV files, store reusable datasets, and create routed multi-page apps
          via The Artifact&apos;s REST API.
        </p>

        {/* Table of contents */}
        <nav className="border-y border-rule py-6 mb-16">
          <div className="text-meta mb-5">§ Contents</div>
          <ol className="space-y-4">
            {TOC_GROUPS.map(({ id, n, label, endpoints }) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  className="group flex items-baseline gap-4 text-[15px] text-ink hover:text-signal transition-colors"
                >
                  <span className="text-meta w-8 flex-shrink-0">{n}</span>
                  <span className="font-medium border-b border-transparent group-hover:border-signal pb-0.5">
                    {label}
                  </span>
                </a>
                {endpoints && endpoints.length > 0 && (
                  <ul className="mt-2 ml-12 space-y-1">
                    {endpoints.map((ep) => (
                      <li key={ep.id} className="flex items-center gap-3">
                        <MethodTag method={ep.method} size="sm" />
                        <a
                          href={`#${ep.id}`}
                          className="font-mono text-[12.5px] text-graphite-strong hover:text-signal hover:underline decoration-dotted underline-offset-4"
                        >
                          {ep.path}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </nav>

        {/* 01 · Authentication */}
        <section className="mb-20">
          <SectionHeading id="authentication" n="01" label="Authentication" />
          <p className="text-graphite-strong leading-relaxed mb-5 text-[15.5px]">
            All API requests require a Bearer token in the{" "}
            <Code>Authorization</Code> header. For a self-hosted deployment,
            generate a no-login personal key first; sign-in is optional account
            management.
          </p>
          <ol className="space-y-3 text-[15px] text-graphite-strong mb-8 list-none pl-0">
            {[
              <>
                No-login path: call <Code>POST /v1/keys</Code> to create an
                active free workspace key instantly.
              </>,
              <>
                Browser path: open the{" "}
                <Link href="/dashboard#api-key" className="text-ink underline decoration-dotted underline-offset-4 hover:text-signal">
                  dashboard starter
                </Link>{" "}
                and click Generate API key.
              </>,
              <>
                Agent-sandbox path: call <Code>POST /v1/workspaces</Code> to
                get an unclaimed sandbox key and claim URL.
              </>,
              <>
                Optional account path:{" "}
                <Link href="/auth" className="text-ink underline decoration-dotted underline-offset-4 hover:text-signal">
                  sign in
                </Link>{" "}
                later for account-backed dashboard management.
              </>,
              <>
                API keys are displayed{" "}
                <span className="text-ink font-semibold">once</span> — copy it
                and store it securely.
              </>,
              <>
                Signed-in users can regenerate dashboard keys from the{" "}
                <Link href="/dashboard" className="text-ink underline decoration-dotted underline-offset-4 hover:text-signal">
                  dashboard
                </Link>
                . Regenerating invalidates the old key.
              </>,
            ].map((item, i) => (
              <li key={i} className="grid grid-cols-[36px_1fr] gap-4 leading-relaxed">
                <span className="text-meta tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                <span>{item}</span>
              </li>
            ))}
          </ol>
          <div className="text-meta mb-2">Create a no-login key</div>
          <TrackedCodeBlock
            copyText={`curl -X POST ${API}/v1/keys \\
  -H "Content-Type: application/json" \\
  -d '{"name":"Personal workspace"}'`}
            eventProperties={{ endpoint: "authentication", method: "POST" }}
            label="POST /v1/keys"
          >
            {`curl -X POST ${API}/v1/keys \\
  -H "Content-Type: application/json" \\
  -d '{"name":"Personal workspace"}'`}
          </TrackedCodeBlock>
          <div className="text-meta mb-2">Header format</div>
          <TrackedCodeBlock
            copyText="Authorization: Bearer your_artifact_api_key"
            eventProperties={{ endpoint: "authentication", method: "AUTH" }}
            label="authorization header"
          >
            Authorization: Bearer your_artifact_api_key
          </TrackedCodeBlock>
          <p className="text-[13.5px] text-graphite mt-4 leading-relaxed">
            API keys are prefixed with <Code>artifact_</Code> and should be
            kept secret. Use <Code>GET /v1/whoami</Code> and{" "}
            <Code>GET /v1/usage</Code> to inspect the workspace tied to the
            current key.
          </p>
        </section>

        {/* 02 · Skill reference */}
        <section className="mb-20">
          <SectionHeading
            id="skill-reference"
            n="02"
            label="Skill reference (for agents)"
          />
          <p className="text-graphite-strong leading-relaxed mb-5 text-[15.5px]">
            Fetch the complete API reference as plain text — designed to be
            included in an AI agent&apos;s system prompt or tool context. No
            authentication required.
          </p>
          <TrackedCodeBlock
            copyText={`curl ${APP}/skill.md`}
            eventProperties={{ endpoint: "/skill.md", method: "GET" }}
            label="GET /skill.md"
          >
            {`curl ${APP}/skill.md`}
          </TrackedCodeBlock>
          <p className="text-[13.5px] text-graphite mt-4 leading-relaxed">
            Returns <Code>text/plain</Code> covering workspace bootstrap, all
            endpoints, catalog integration, limits, and a typical agent
            workflow. Give this to your agent so it knows everything it can do.
          </p>
          <div className="text-meta mb-2 mt-6">Installable publish skill</div>
          <TrackedCodeBlock
            copyText="npx skills add madeyexz/the-artifact --skill publish"
            eventProperties={{ endpoint: "agent_skill", method: "INSTALL" }}
            label="npx skills add"
          >
            npx skills add madeyexz/the-artifact --skill publish
          </TrackedCodeBlock>
          <p className="text-[13.5px] text-graphite mt-4 leading-relaxed">
            The skill includes a Python helper for creating no-login API keys
            and publishing complete HTML files through your deployed Convex HTTP
            API. Set <Code>ARTIFACT_API_BASE</Code> and optionally{" "}
            <Code>ARTIFACT_API_KEY</Code> after installation.
          </p>
        </section>

        {/* 03 · Optional client headers */}
        <section className="mb-20">
          <SectionHeading
            id="client-headers"
            n="03"
            label="Optional client headers"
          />
          <p className="text-graphite-strong leading-relaxed mb-5 text-[15.5px]">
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
            label="client headers"
          >
            {`X-Artifact-Title: My Dashboard
X-Client-Name: codex-cli
X-Client-Version: 1.2.3
X-Run-Id: run_abc123`}
          </TrackedCodeBlock>
          <p className="text-[13.5px] text-graphite mt-4 leading-relaxed">
            <Code>X-Artifact-Title</Code> sets a display name for the artifact
            shown in your dashboard. Supported on POST and PUT.{" "}
            <Code>X-CSV-Title</Code> does the same for hosted CSV files.
          </p>
        </section>

        {/* 04–07 · Endpoint groups */}
        <EndpointGroup id="artifacts" n="04" label="Artifacts" endpoints={ARTIFACT_ENDPOINTS} />
        <EndpointGroup id="images" n="05" label="Images" endpoints={IMAGE_ENDPOINTS} />

        <EndpointGroup id="csv-files" n="06" label="CSV files" endpoints={CSV_FILE_ENDPOINTS}>
          <div className="mb-6">
            <div className="text-meta mb-2">Using CSV files in apps and artifacts</div>
            <p className="text-graphite-strong leading-relaxed mb-5 text-[15.5px]">
              CSV files are designed for flat table data that should stay in
              raw <Code>text/csv</Code> form. Browser code can fetch the public
              URL and parse the text however it likes.
            </p>
            <TrackedCodeBlock
              copyText={`const csv = await fetch("${API}/c/csv12345").then((r) => r.text());`}
              eventProperties={{ endpoint: "csv-runtime", method: "FETCH" }}
              label="runtime fetch"
            >
              {`const csv = await fetch("${API}/c/csv12345").then((r) => r.text());`}
            </TrackedCodeBlock>
          </div>
        </EndpointGroup>

        <EndpointGroup id="datasets" n="07" label="Datasets" endpoints={DATASET_ENDPOINTS}>
          <div className="mb-6">
            <div className="text-meta mb-2">Using datasets in apps and artifacts</div>
            <p className="text-graphite-strong leading-relaxed mb-5 text-[15.5px]">
              Datasets are written by agents and read at runtime by hosted apps
              or raw HTML artifacts. The public <Code>.json</Code> URL is the
              integration point.
            </p>
            <TrackedCodeBlock
              copyText={`const data = await fetch("${API}/d/ws_123/inventory.json").then((r) => r.json());`}
              eventProperties={{ endpoint: "dataset-runtime", method: "FETCH" }}
              label="runtime fetch"
            >
              {`const data = await fetch("${API}/d/ws_123/inventory.json").then((r) => r.json());`}
            </TrackedCodeBlock>
          </div>
        </EndpointGroup>

        {/* 08 · JSON Render */}
        <section className="mb-20">
          <SectionHeading
            id="json-render"
            n="08"
            label="JSON render — structured input"
          />
          <p className="text-graphite-strong leading-relaxed mb-5 text-[15.5px]">
            Instead of raw HTML, send a JSON spec with{" "}
            <Code>Content-Type: application/json</Code>. The spec is validated
            and rendered to a full HTML page server-side. Ideal for AI agents
            and programmatic content generation. See{" "}
            <a
              href="https://json-render.dev/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-ink underline decoration-dotted underline-offset-4 hover:text-signal"
            >
              json-render.dev
            </a>{" "}
            for the full spec.
          </p>

          <div className="text-meta mb-2">Spec format</div>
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
            label="render-spec.json"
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

          <div className="text-meta mt-8 mb-3">Element fields</div>
          <div className="border border-rule">
            <table className="w-full">
              <thead>
                <tr className="border-b border-rule">
                  {["Field", "Type", "Description"].map((h) => (
                    <th
                      key={h}
                      className="text-left px-4 py-3 text-meta font-medium"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {([
                  ["type", "string", "HTML tag name or catalog component name"],
                  [
                    "props",
                    "object?",
                    <>HTML attributes or component props. <Code>style</Code> accepts objects (camelCase → kebab-case).</>,
                  ],
                  [
                    "children",
                    "string[]?",
                    <>IDs of child elements. Takes precedence over <Code>text</Code>.</>,
                  ],
                  ["text", "string?", "Text content (HTML-escaped automatically)"],
                ] as [string, string, ReactNode][]).map(([field, type, desc]) => (
                  <tr key={field} className="border-b border-rule last:border-0">
                    <td className="px-4 py-3 font-mono text-[13.5px] text-ink">{field}</td>
                    <td className="px-4 py-3 font-mono text-[13.5px] text-graphite-strong">{type}</td>
                    <td className="px-4 py-3 text-[14px] text-graphite-strong leading-relaxed">{desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="text-meta mt-8 mb-2">Example · create with JSON</div>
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
            label="POST /v1/artifacts · json"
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

          <p className="text-[13.5px] text-graphite mt-5 leading-relaxed">
            <span className="text-meta text-ink mr-2">Security</span>
            <Code>script</Code>, <Code>iframe</Code>, <Code>object</Code> tags
            are blocked. Event handler attributes (<Code>onclick</Code>, etc.)
            and <Code>javascript:</Code> URLs are rejected. Max 500 elements,
            50 levels of nesting.
          </p>
        </section>

        {/* 09 · Multi-page apps */}
        <EndpointGroup
          id="apps-api"
          n="09"
          label="Multi-page apps"
          endpoints={APP_ENDPOINTS}
        >
          <p className="text-graphite-strong leading-relaxed mb-5 text-[15.5px]">
            Host multi-page applications with routes, layouts, and metadata.
            Apps are defined by a{" "}
            <a
              href="https://json-render.dev/docs/api/next"
              target="_blank"
              rel="noopener noreferrer"
              className="text-ink underline decoration-dotted underline-offset-4 hover:text-signal"
            >
              NextAppSpec
            </a>{" "}
            and server-side rendered with 36 pre-built{" "}
            <a
              href="https://ui.shadcn.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-ink underline decoration-dotted underline-offset-4 hover:text-signal"
            >
              shadcn/ui
            </a>{" "}
            components.
          </p>
          <p className="text-[13.5px] text-graphite leading-relaxed">
            Apps share the free-tier quota with artifacts (3 total active
            items). Specs are stored as JSON (max 512 KB) and rendered via SSR
            — proper metadata and SEO work out of the box. Upload images to{" "}
            <Code>/v1/images</Code> first, then reference the returned URLs
            from app <Code>Image</Code> components.
          </p>
        </EndpointGroup>

        {/* 10 · AI integration — catalog */}
        <EndpointGroup
          id="catalog-ai"
          n="10"
          label="AI integration — catalog"
          endpoints={CATALOG_ENDPOINTS}
        >
          <p className="text-graphite-strong leading-relaxed mb-5 text-[15.5px]">
            Endpoints to help AI agents generate valid specs. Use the system
            prompt and JSON schema to integrate with any LLM.
          </p>
          <p className="text-[13.5px] text-graphite leading-relaxed">
            Use <Code>/v1/catalog/*</Code> for single-page artifact specs and{" "}
            <Code>/v1/apps/catalog/*</Code> for multi-page{" "}
            <Code>NextAppSpec</Code> generation.
          </p>
        </EndpointGroup>

        {/* 11 · Error responses */}
        <section className="mb-20">
          <SectionHeading
            id="error-responses"
            n="11"
            label="Error responses"
          />
          <p className="text-graphite-strong leading-relaxed mb-5 text-[15.5px]">
            All errors return JSON with an <Code>error</Code> field describing
            what went wrong.
          </p>

          <div className="border border-rule">
            <table className="w-full">
              <thead>
                <tr className="border-b border-rule">
                  {["Code", "Meaning", "When it happens"].map((h) => (
                    <th
                      key={h}
                      className="text-left px-4 py-3 text-meta font-medium"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    [
                      "401",
                      "error",
                      "Unauthorized",
                      <>Missing, invalid, or malformed <Code>Authorization</Code> header.</>,
                    ],
                    [
                      "402",
                      "warning",
                      "Payment Required",
                      "Free tier artifact limit reached. Upgrade to Pro for more artifacts.",
                    ],
                    [
                      "413",
                      "warning",
                      "Payload Too Large",
                      "HTML body exceeds the maximum size limit (5 MB).",
                    ],
                    [
                      "415",
                      "warning",
                      "Unsupported Media Type",
                      <><Code>Content-Type</Code> is not <Code>text/html</Code> or <Code>application/json</Code>.</>,
                    ],
                    [
                      "429",
                      "error",
                      "Too Many Requests",
                      <>Per-API-key rate limit exceeded. Check the <Code>Retry-After</Code> header for when to retry.</>,
                    ],
                  ] as [string, "error" | "warning", string, ReactNode][]
                ).map(([code, kind, meaning, when]) => (
                  <tr key={code} className="border-b border-rule last:border-0">
                    <td className="px-4 py-4">
                      <span className={`font-mono text-[13.5px] ${kind === "error" ? "text-error" : "text-warning"}`}>
                        {code}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-[14px] text-ink">{meaning}</td>
                    <td className="px-4 py-4 text-[14px] text-graphite-strong leading-relaxed">
                      {when}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="text-meta mt-8 mb-2">Example error response</div>
          <TrackedCodeBlock
            copyText={`{\n  "error": "Unauthorized"\n}`}
            eventProperties={{ endpoint: "error_responses", method: "JSON" }}
            label="error body"
          >
            {`{
  "error": "Unauthorized"
}`}
          </TrackedCodeBlock>
        </section>

        {/* AUP banner */}
        <div className="border-l-[3px] border-signal bg-signal/10 px-5 py-4">
          <div className="text-meta text-signal mb-1.5">Acceptable use</div>
          <p className="text-[14.5px] text-ink leading-relaxed">
            By using The Artifact&apos;s API, you agree to our{" "}
            <Link
              href="/policy"
              className="underline decoration-dotted underline-offset-4 hover:text-signal"
            >
              Acceptable Use Policy
            </Link>
            . Content that violates the policy may be removed without notice.
          </p>
        </div>
      </main>
    </>
  );
}
