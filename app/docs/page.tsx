import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "API Documentation — my-site.io",
  description:
    "API reference for my-site.io: create, update, list, and delete hosted HTML artifacts.",
};

const API_BASE =
  process.env.NEXT_PUBLIC_CONVEX_SITE_URL ?? "https://YOUR_DEPLOYMENT.convex.site";

function CodeBlock({ children }: { children: string }) {
  return (
    <pre className="bg-gray-900 text-gray-100 rounded-lg p-4 overflow-x-auto text-sm leading-relaxed">
      <code>{children}</code>
    </pre>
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
    POST: "bg-green-100 text-green-800",
    PUT: "bg-blue-100 text-blue-800",
    GET: "bg-purple-100 text-purple-800",
    DELETE: "bg-red-100 text-red-800",
  };

  return (
    <section id={id} className="scroll-mt-8">
      <div className="flex items-center gap-3 mb-3">
        <span
          className={`text-xs font-bold px-2 py-1 rounded ${methodColors[method] ?? "bg-gray-100 text-gray-800"}`}
        >
          {method}
        </span>
        <code className="text-base font-mono text-gray-900">{path}</code>
      </div>
      <h3 className="text-lg font-semibold text-gray-900 mb-2">{title}</h3>
      <p className="text-gray-600 mb-4">{description}</p>

      <h4 className="text-sm font-semibold text-gray-700 mb-2">
        Example Request
      </h4>
      <CodeBlock>{curlExample}</CodeBlock>

      <h4 className="text-sm font-semibold text-gray-700 mt-4 mb-2">
        Example Response
      </h4>
      <CodeBlock>{responseExample}</CodeBlock>

      {notes && (
        <p className="text-sm text-gray-500 mt-3">{notes}</p>
      )}
    </section>
  );
}

export default function DocsPage() {
  return (
    <>
      {/* Navigation Header */}
      <header className="border-b border-gray-200 bg-white">
        <nav className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link href="/" className="text-lg font-bold text-gray-900">
            my-site.io
          </Link>
          <div className="flex items-center gap-6">
            <Link
              href="/docs"
              className="text-sm text-gray-900 font-medium transition-colors"
            >
              Docs
            </Link>
            <Link
              href="/dashboard"
              className="text-sm text-gray-600 hover:text-gray-900 transition-colors"
            >
              Dashboard
            </Link>
            <Link
              href="/auth"
              className="text-sm bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition-colors"
            >
              Sign Up
            </Link>
          </div>
        </nav>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-12">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          API Documentation
        </h1>
        <p className="text-gray-600 mb-10">
          Everything you need to create, update, list, and delete hosted HTML
          artifacts via the my-site.io REST API.
        </p>

        {/* Table of Contents */}
        <nav className="mb-12 p-4 bg-gray-50 rounded-lg border border-gray-200">
          <h2 className="text-sm font-semibold text-gray-700 mb-3">
            On This Page
          </h2>
          <ul className="space-y-1 text-sm">
            <li>
              <a
                href="#authentication"
                className="text-blue-600 hover:underline"
              >
                Authentication
              </a>
            </li>
            <li>
              <a
                href="#create-artifact"
                className="text-blue-600 hover:underline"
              >
                POST /v1/artifacts — Create Artifact
              </a>
            </li>
            <li>
              <a
                href="#update-artifact"
                className="text-blue-600 hover:underline"
              >
                PUT /v1/artifacts/:id — Update Artifact
              </a>
            </li>
            <li>
              <a
                href="#list-artifacts"
                className="text-blue-600 hover:underline"
              >
                GET /v1/artifacts — List Artifacts
              </a>
            </li>
            <li>
              <a
                href="#delete-artifact"
                className="text-blue-600 hover:underline"
              >
                DELETE /v1/artifacts/:id — Delete Artifact
              </a>
            </li>
            <li>
              <a
                href="#error-responses"
                className="text-blue-600 hover:underline"
              >
                Error Responses
              </a>
            </li>
          </ul>
        </nav>

        {/* Authentication Section */}
        <section id="authentication" className="mb-12 scroll-mt-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            Authentication
          </h2>
          <p className="text-gray-600 mb-4">
            All API requests require a Bearer token in the{" "}
            <code className="bg-gray-100 px-1.5 py-0.5 rounded text-sm font-mono">
              Authorization
            </code>{" "}
            header. Here&apos;s how to get your API key:
          </p>
          <ol className="list-decimal pl-6 text-gray-700 space-y-2 mb-6">
            <li>
              <Link href="/auth" className="text-blue-600 hover:underline">
                Sign in with GitHub
              </Link>{" "}
              to create or access your dashboard account.
            </li>
            <li>
              Open the{" "}
              <Link
                href="/dashboard"
                className="text-blue-600 hover:underline"
              >
                dashboard
              </Link>{" "}
              after sign-in.
            </li>
            <li>
              Generate your API key from the dashboard. It is displayed{" "}
              <strong>once</strong>, so copy it and store it securely.
            </li>
            <li>
              If you lose your key, regenerate it from the{" "}
              <Link
                href="/dashboard"
                className="text-blue-600 hover:underline"
              >
                dashboard
              </Link>
              . Regenerating invalidates the old key.
            </li>
          </ol>
          <p className="text-gray-600 mb-3">
            Include your key in every request:
          </p>
          <CodeBlock>
            {`Authorization: Bearer msa_your_api_key`}
          </CodeBlock>
          <p className="text-sm text-gray-500 mt-3">
            API keys are prefixed with{" "}
            <code className="bg-gray-100 px-1 py-0.5 rounded text-xs font-mono">
              msa_
            </code>{" "}
            and should be kept secret. Never commit them to source control.
          </p>
        </section>

        <hr className="border-gray-200 mb-12" />

        {/* Endpoints */}
        <h2 className="text-2xl font-bold text-gray-900 mb-8">Endpoints</h2>

        <div className="space-y-12">
          {/* POST /v1/artifacts */}
          <EndpointSection
            method="POST"
            path="/v1/artifacts"
            id="create-artifact"
            title="Create Artifact"
            description="Upload raw HTML and receive a live public URL. The HTML is stored and immediately accessible."
            curlExample={`curl -X POST ${API_BASE}/v1/artifacts \\
  -H "Authorization: Bearer msa_your_api_key" \\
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
  -H "Authorization: Bearer msa_your_api_key" \\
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
  -H "Authorization: Bearer msa_your_api_key"`}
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
  -H "Authorization: Bearer msa_your_api_key"`}
            responseExample={`{
  "id": "abc123",
  "deleted": true
}`}
            notes="Deleting an artifact frees up your quota slot on the free tier."
          />
        </div>

        <hr className="border-gray-200 my-12" />

        {/* Error Responses */}
        <section id="error-responses" className="mb-12 scroll-mt-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            Error Responses
          </h2>
          <p className="text-gray-600 mb-6">
            All errors return JSON with an{" "}
            <code className="bg-gray-100 px-1.5 py-0.5 rounded text-sm font-mono">
              error
            </code>{" "}
            field describing what went wrong.
          </p>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border border-gray-200 rounded-lg">
              <thead>
                <tr className="bg-gray-50">
                  <th className="text-left px-4 py-3 font-semibold text-gray-700 border-b border-gray-200">
                    Status Code
                  </th>
                  <th className="text-left px-4 py-3 font-semibold text-gray-700 border-b border-gray-200">
                    Meaning
                  </th>
                  <th className="text-left px-4 py-3 font-semibold text-gray-700 border-b border-gray-200">
                    When It Happens
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                <tr>
                  <td className="px-4 py-3">
                    <code className="bg-red-50 text-red-700 px-1.5 py-0.5 rounded font-mono text-xs">
                      401
                    </code>
                  </td>
                  <td className="px-4 py-3 text-gray-700">Unauthorized</td>
                  <td className="px-4 py-3 text-gray-600">
                    Missing, invalid, or malformed{" "}
                    <code className="bg-gray-100 px-1 py-0.5 rounded text-xs font-mono">
                      Authorization
                    </code>{" "}
                    header.
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3">
                    <code className="bg-yellow-50 text-yellow-700 px-1.5 py-0.5 rounded font-mono text-xs">
                      402
                    </code>
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    Payment Required
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    Free tier artifact limit reached. Upgrade to Pro for more
                    artifacts.
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3">
                    <code className="bg-orange-50 text-orange-700 px-1.5 py-0.5 rounded font-mono text-xs">
                      413
                    </code>
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    Payload Too Large
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    HTML body exceeds the maximum size limit (5 MB).
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3">
                    <code className="bg-orange-50 text-orange-700 px-1.5 py-0.5 rounded font-mono text-xs">
                      415
                    </code>
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    Unsupported Media Type
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    <code className="bg-gray-100 px-1 py-0.5 rounded text-xs font-mono">
                      Content-Type
                    </code>{" "}
                    is not{" "}
                    <code className="bg-gray-100 px-1 py-0.5 rounded text-xs font-mono">
                      text/html
                    </code>
                    .
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3">
                    <code className="bg-red-50 text-red-700 px-1.5 py-0.5 rounded font-mono text-xs">
                      429
                    </code>
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    Too Many Requests
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    Per-API-key rate limit exceeded. Check the{" "}
                    <code className="bg-gray-100 px-1 py-0.5 rounded text-xs font-mono">
                      Retry-After
                    </code>{" "}
                    header for when to retry.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <h3 className="text-base font-semibold text-gray-700 mt-6 mb-2">
            Example Error Response
          </h3>
          <CodeBlock>
            {`{
  "error": "Unauthorized"
}`}
          </CodeBlock>
        </section>

        {/* Acceptable Use Policy Link */}
        <section className="mb-12 p-4 bg-gray-50 rounded-lg border border-gray-200">
          <p className="text-sm text-gray-600">
            By using the my-site.io API, you agree to our{" "}
            <Link
              href="/policy"
              className="text-blue-600 hover:underline font-medium"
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
