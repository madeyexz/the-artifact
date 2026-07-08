"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { captureAnalyticsEvent } from "@/lib/analytics/client";

const SITE_URL =
  process.env.NEXT_PUBLIC_CONVEX_SITE_URL ?? "https://your-site.convex.site";

const curlArtifactRaw = `curl -X POST ${SITE_URL}/v1/artifacts \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: text/html" \\
  --data-binary @report.html`;

const resourceRows = [
  ["/v1/artifacts", "HTML reports and JSON render specs"],
  ["/v1/images", "Hosted images for artifacts and apps"],
  ["/v1/csv-files", "Raw CSV files with stable public URLs"],
  ["/v1/datasets", "Reusable JSON datasets by workspace"],
  ["/v1/apps", "Routed multi-page app specs"],
];

function trackCta(ctaLocation: string, destination: string) {
  captureAnalyticsEvent("landing_cta_clicked", {
    source_surface: "landing",
    cta_location: ctaLocation,
    destination,
  });
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          captureAnalyticsEvent("landing_example_copied", {
            source_surface: "landing",
          });
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          /* ignore */
        }
      }}
      className="text-sm text-graphite hover:text-ink transition-colors"
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function CodeBlock() {
  return (
    <div className="min-w-0 border border-rule bg-surface">
      <div className="flex items-center justify-between border-b border-rule px-4 py-3">
        <span className="font-mono text-xs text-graphite">POST /v1/artifacts</span>
        <CopyButton text={curlArtifactRaw} />
      </div>
      <pre className="max-w-full overflow-x-auto px-4 py-4 font-mono text-[13px] leading-6 text-ink">
        {curlArtifactRaw}
      </pre>
    </div>
  );
}

function Nav() {
  return (
    <nav className="border-b border-rule bg-paper/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-5 sm:px-6">
        <Link href="/" className="flex items-center gap-3">
          <span aria-hidden="true" className="h-3 w-3 bg-signal" />
          <span className="text-sm font-semibold text-ink">my-site.io</span>
        </Link>
        <div className="flex items-center gap-4 text-sm text-graphite sm:gap-5">
          <Link href="/docs" className="hover:text-ink transition-colors">
            docs
          </Link>
          <Link href="/dashboard" className="hover:text-ink transition-colors">
            dashboard
          </Link>
          <Link
            href="/auth"
            onClick={() => trackCta("nav", "auth")}
            className="text-ink hover:text-signal transition-colors"
          >
            sign up
          </Link>
        </div>
      </div>
    </nav>
  );
}

export default function LandingPage() {
  return (
    <main className="min-h-screen bg-paper">
      <Nav />

      <section className="mx-auto grid max-w-5xl gap-12 px-5 py-16 sm:px-6 md:grid-cols-[1fr_0.9fr] md:py-24">
        <div className="flex min-w-0 flex-col justify-center">
          <p className="mb-5 font-mono text-xs text-graphite">
            Open-source hosting API for agent output
          </p>
          <h1 className="display-hero mb-6 max-w-3xl text-4xl text-ink sm:text-5xl md:text-7xl">
            Publish AI output as a page.
          </h1>
          <p className="mb-8 max-w-xl text-lg leading-8 text-graphite-strong">
            Claude or ChatGPT can draft the report. my-site.io hosts it with one
            request, returns a public URL, and keeps the dashboard small enough
            to understand in one sitting.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/auth"
              onClick={() => trackCta("hero_primary", "auth")}
              className="bg-signal px-5 py-3 text-sm font-semibold text-signal-ink hover:bg-signal/90 transition-colors"
            >
              Get started
            </Link>
            <Link
              href="/docs"
              onClick={() => trackCta("hero_secondary", "docs")}
              className="border-b border-rule pb-1 text-sm font-semibold text-ink hover:border-ink transition-colors"
            >
              Read the API docs
            </Link>
          </div>
        </div>

        <aside className="min-w-0 space-y-3">
          <CodeBlock />
          <div className="border border-rule bg-surface px-4 py-4">
            <div className="mb-4 flex items-center gap-3">
              <Image
                src="/icon-512.png"
                alt=""
                width={40}
                height={40}
                className="border border-rule"
                priority
              />
              <div>
                <p className="text-sm font-semibold text-ink">Live URL</p>
                <p className="font-mono text-xs text-graphite">created in one request</p>
              </div>
            </div>
            <p className="break-all font-mono text-sm text-signal">
              {SITE_URL}/a/7kQ4n2/report
            </p>
          </div>
        </aside>
      </section>

      <section className="border-y border-rule bg-surface">
        <div className="mx-auto grid max-w-5xl gap-8 px-5 py-12 sm:px-6 md:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="mb-3 font-mono text-xs text-graphite">What it hosts</p>
            <h2 className="display-section text-3xl text-ink md:text-4xl">
              One API, five public URL types.
            </h2>
          </div>
          <div className="divide-y divide-rule border-y border-rule">
            {resourceRows.map(([path, description]) => (
              <div
                key={path}
                className="grid gap-2 py-4 text-sm sm:grid-cols-[150px_1fr]"
              >
                <code className="font-mono text-ink">{path}</code>
                <span className="text-graphite-strong">{description}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-5xl gap-6 px-5 py-14 sm:px-6 md:grid-cols-3">
        {[
          ["1", "Generate", "Ask an agent to produce HTML, a JSON render spec, images, CSV, or a small app."],
          ["2", "Publish", "Send the payload to the REST API with an Authorization Bearer token."],
          ["3", "Share", "Use the returned URL in email, Slack, a doc, or a client review thread."],
        ].map(([step, title, body]) => (
          <div key={step} className="border-t border-rule pt-5">
            <p className="mb-6 font-mono text-xs text-graphite">{step}</p>
            <h3 className="mb-3 text-lg font-semibold text-ink">{title}</h3>
            <p className="text-sm leading-6 text-graphite-strong">{body}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto max-w-5xl px-5 pb-16 sm:px-6">
        <div className="grid gap-6 border border-rule bg-surface px-5 py-5 md:grid-cols-[1fr_1fr] md:px-6">
          <div>
            <p className="mb-2 font-mono text-xs text-graphite">Simple to run</p>
            <p className="text-sm leading-6 text-graphite-strong">
              Apache-2.0, documented self-hosting, and Stripe is optional. A
              free-only instance can run without billing keys.
            </p>
          </div>
          <div>
            <p className="mb-2 font-mono text-xs text-graphite">Agent-ready</p>
            <p className="text-sm leading-6 text-graphite-strong">
              The app catalog prompt lives at <code>/v1/apps/catalog/prompt</code>{" "}
              and the schema lives at <code>/v1/apps/catalog/schema</code>.
            </p>
          </div>
        </div>
      </section>

      <section className="border-t border-rule">
        <div className="mx-auto flex max-w-5xl flex-col gap-5 px-5 py-12 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="mb-2 text-2xl font-semibold text-ink">
              Start with three free active artifacts.
            </h2>
            <p className="text-sm text-graphite-strong">
              No credit card. Upgrade later if you want permanent URLs.
            </p>
          </div>
          <Link
            href="/auth"
            onClick={() => trackCta("bottom", "auth")}
            className="w-fit bg-signal px-5 py-3 text-sm font-semibold text-signal-ink hover:bg-signal/90 transition-colors"
          >
            Get started
          </Link>
        </div>
      </section>
    </main>
  );
}
