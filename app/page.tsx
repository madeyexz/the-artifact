import Link from "next/link";

const SITE_URL =
  process.env.NEXT_PUBLIC_CONVEX_SITE_URL ?? "https://YOUR_DEPLOYMENT.convex.site";

export default function LandingPage() {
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
              className="text-sm text-gray-600 hover:text-gray-900 transition-colors"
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

      <main>
        {/* Hero Section */}
        <section className="max-w-5xl mx-auto px-6 py-20 text-center">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-6 leading-tight">
            One-request static hosting
            <br />
            for agents
          </h1>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto mb-10">
            Send raw HTML in a single API call. Get a live public URL back
            instantly. Built for developers building agents, tools, and CI
            workflows.
          </p>
          <div className="flex items-center justify-center gap-4">
            <Link
              href="/auth"
              className="bg-blue-600 text-white px-6 py-3 rounded-md text-base font-medium hover:bg-blue-700 transition-colors"
            >
              Get Started
            </Link>
            <Link
              href="/docs"
              className="text-gray-700 border border-gray-300 px-6 py-3 rounded-md text-base font-medium hover:bg-gray-50 transition-colors"
            >
              Read the Docs
            </Link>
          </div>
        </section>

        {/* Curl Example Section */}
        <section className="bg-gray-50 border-y border-gray-200">
          <div className="max-w-5xl mx-auto px-6 py-16">
            <h2 className="text-2xl font-bold text-gray-900 mb-2 text-center">
              Deploy in one request
            </h2>
            <p className="text-gray-600 text-center mb-8">
              A single <code className="bg-gray-200 px-1.5 py-0.5 rounded text-sm font-mono">curl</code> command is all you need.
            </p>
            <div className="max-w-2xl mx-auto">
              <pre className="bg-gray-900 text-gray-100 rounded-lg p-6 overflow-x-auto text-sm leading-relaxed">
                <code>{`curl -X POST ${SITE_URL}/v1/artifacts \\
  -H "Authorization: Bearer msa_your_api_key" \\
  -H "Content-Type: text/html" \\
  -d '<html><body><h1>Hello from my agent!</h1></body></html>'`}</code>
              </pre>
              <p className="text-sm text-gray-500 mt-3 text-center">
                Returns <code className="bg-gray-200 px-1 py-0.5 rounded text-xs font-mono">{"{ \"id\": \"abc123\", \"url\": \"https://...\" }"}</code>
              </p>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section className="max-w-5xl mx-auto px-6 py-16">
          <div className="grid md:grid-cols-3 gap-8">
            <div className="text-center">
              <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mx-auto mb-4">
                <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Instant</h3>
              <p className="text-gray-600 text-sm">
                One POST request, one live URL. No build step, no deploy pipeline.
              </p>
            </div>
            <div className="text-center">
              <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mx-auto mb-4">
                <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Secure</h3>
              <p className="text-gray-600 text-sm">
                API key auth, sandboxed serving, isolated origins. Your artifacts stay safe.
              </p>
            </div>
            <div className="text-center">
              <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mx-auto mb-4">
                <svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">API-First</h3>
              <p className="text-gray-600 text-sm">
                Full CRUD via REST. Create, update, list, and delete artifacts programmatically.
              </p>
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section className="bg-gray-50 border-y border-gray-200">
          <div className="max-w-5xl mx-auto px-6 py-16">
            <h2 className="text-2xl font-bold text-gray-900 mb-2 text-center">
              Simple pricing
            </h2>
            <p className="text-gray-600 text-center mb-10">
              Start free. Upgrade when you need more.
            </p>
            <div className="grid md:grid-cols-2 gap-8 max-w-3xl mx-auto">
              {/* Free Plan */}
              <div className="bg-white border border-gray-200 rounded-lg p-8">
                <h3 className="text-lg font-semibold text-gray-900 mb-1">Free</h3>
                <div className="mb-6">
                  <span className="text-4xl font-bold text-gray-900">$0</span>
                  <span className="text-gray-500 ml-1">/mo</span>
                </div>
                <ul className="space-y-3 text-sm text-gray-600 mb-8">
                  <li className="flex items-start gap-2">
                    <svg className="w-5 h-5 text-gray-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    3 active artifacts
                  </li>
                  <li className="flex items-start gap-2">
                    <svg className="w-5 h-5 text-gray-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    24-hour artifact expiry
                  </li>
                  <li className="flex items-start gap-2">
                    <svg className="w-5 h-5 text-gray-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    60 API requests/min
                  </li>
                </ul>
                <Link
                  href="/auth"
                  className="block w-full text-center border border-gray-300 text-gray-700 px-6 py-3 rounded-md text-sm font-medium hover:bg-gray-50 transition-colors"
                >
                  Get Started
                </Link>
              </div>
              {/* Pro Plan */}
              <div className="bg-white border-2 border-blue-600 rounded-lg p-8 relative">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-xs font-medium px-3 py-1 rounded-full">
                  Recommended
                </div>
                <h3 className="text-lg font-semibold text-gray-900 mb-1">Pro</h3>
                <div className="mb-6">
                  <span className="text-4xl font-bold text-gray-900">$9</span>
                  <span className="text-gray-500 ml-1">/mo</span>
                </div>
                <ul className="space-y-3 text-sm text-gray-600 mb-8">
                  <li className="flex items-start gap-2">
                    <svg className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    Unlimited active artifacts
                  </li>
                  <li className="flex items-start gap-2">
                    <svg className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    No automatic expiry
                  </li>
                  <li className="flex items-start gap-2">
                    <svg className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    120 API requests/min
                  </li>
                </ul>
                <Link
                  href="/auth"
                  className="block w-full text-center bg-blue-600 text-white px-6 py-3 rounded-md text-sm font-medium hover:bg-blue-700 transition-colors"
                >
                  Upgrade to Pro
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* CTA Section */}
        <section className="bg-gray-900 text-white">
          <div className="max-w-5xl mx-auto px-6 py-16 text-center">
            <h2 className="text-2xl font-bold mb-4">Ready to deploy?</h2>
            <p className="text-gray-400 mb-8 max-w-lg mx-auto">
              Sign up for free and start hosting artifacts in seconds. No credit card required.
            </p>
            <Link
              href="/auth"
              className="inline-block bg-blue-600 text-white px-6 py-3 rounded-md text-base font-medium hover:bg-blue-500 transition-colors"
            >
              Get Started
            </Link>
          </div>
        </section>
      </main>
    </>
  );
}
