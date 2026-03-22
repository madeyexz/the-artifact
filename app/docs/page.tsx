import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { TrackEventOnMount } from "@/components/TrackEventOnMount";
import { TrackedCodeBlock } from "@/components/TrackedCodeBlock";

export const metadata: Metadata = {
  title: "API Documentation — my-site.io",
  description:
    "API reference for my-site.io: create, update, list, and delete hosted HTML artifacts.",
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
            copyText={`X-Client-Name: codex-cli
X-Client-Version: 1.2.3
X-Run-Id: run_abc123`}
            eventProperties={{ endpoint: "client_headers", method: "HEADER" }}
          >
            {`X-Client-Name: codex-cli
X-Client-Version: 1.2.3
X-Run-Id: run_abc123`}
          </TrackedCodeBlock>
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
  -d '<html><body><h1>Hello World</h1></body></html>'`}
            responseExample={`{
  "id": "abc123",
  "url": "${API_BASE}/a/abc123"
}`}
            notes="Free tier: max 3 active artifacts with 24-hour expiry. Pro tier: higher limits, no expiry."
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
