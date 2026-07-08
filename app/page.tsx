"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { AnonymousKeyStarter } from "@/components/AnonymousKeyStarter";
import { captureAnalyticsEvent } from "@/lib/analytics/client";
import { SITE_LABEL } from "@/lib/site";

const EXAMPLE_SITE_URL = "https://<your-deployment>.convex.site";
const SKILL_INSTALL_COMMAND = "npx skills add madeyexz/the-artifact --skill publish";

const AGENT_SETUP_PROMPT = `Set up this repo for the smallest useful self-hosted artifact API.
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
   ${SKILL_INSTALL_COMMAND}
8. Configure the skill:
   export ARTIFACT_API_BASE=https://<your-deployment>.convex.site
   export ARTIFACT_API_KEY=artifact_...
9. Publish a complete HTML file with:
   python3 scripts/publish_html.py page.html --title "My Page"`;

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

function Nav() {
  return (
    <nav className="border-b border-rule bg-paper/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-5 sm:px-6">
        <Link href="/" className="flex items-center gap-3">
          <span aria-hidden="true" className="h-3 w-3 bg-signal" />
          <span className="text-sm font-semibold text-ink">{SITE_LABEL}</span>
        </Link>
        <div className="flex items-center gap-4 text-sm text-graphite sm:gap-5">
          <Link href="/docs" className="hover:text-ink transition-colors">
            docs
          </Link>
          <Link href="/dashboard" className="hover:text-ink transition-colors">
            dashboard
          </Link>
          <a
            href="#api-key"
            onClick={() => trackCta("nav", "api_key")}
            className="text-ink hover:text-signal transition-colors"
          >
            api key
          </a>
        </div>
      </div>
    </nav>
  );
}

export default function LandingPage() {
  const [copiedSetupPrompt, setCopiedSetupPrompt] = useState(false);
  const [copiedSkillInstall, setCopiedSkillInstall] = useState(false);

  async function copySetupPrompt() {
    try {
      await navigator.clipboard.writeText(AGENT_SETUP_PROMPT);
      setCopiedSetupPrompt(true);
      setTimeout(() => setCopiedSetupPrompt(false), 1800);
    } catch {
      /* ignore */
    }
  }

  async function copySkillInstallCommand() {
    try {
      await navigator.clipboard.writeText(SKILL_INSTALL_COMMAND);
      setCopiedSkillInstall(true);
      setTimeout(() => setCopiedSkillInstall(false), 1800);
    } catch {
      /* ignore */
    }
  }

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
            Claude Code or Codex can generate HTML for you, but hosted sharing is
            often tied to team and enterprise plans. {SITE_LABEL} gives you the
            same simple path on your own deployment.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href="#api-key"
              onClick={() => trackCta("hero_primary", "api_key")}
              className="bg-signal px-5 py-3 text-sm font-semibold text-signal-ink hover:bg-signal/90 transition-colors"
            >
              Generate API key
            </a>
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
          <AnonymousKeyStarter sourceSurface="landing" compact />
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
              {EXAMPLE_SITE_URL}/a/7kQ4n2/report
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
          ["2", "Publish", "Generate a no-login API key and send the payload with an Authorization Bearer token."],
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
              Apache-2.0, documented self-hosting, and no-login key generation.
              OAuth and Stripe are optional for account and paid-plan flows.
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

      <section className="border-y border-rule bg-surface">
        <div className="mx-auto grid max-w-5xl gap-8 px-5 py-12 sm:px-6 md:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="mb-3 font-mono text-xs text-graphite">Agent setup</p>
            <h2 className="display-section text-3xl text-ink md:text-4xl">
              Give this prompt to your coding agent.
            </h2>
            <p className="mt-4 text-sm leading-6 text-graphite-strong">
              Convex alone can run the publishing API. Add Vercel only for the
              Next.js web app, dashboard, auth, and routed app renderer.
            </p>
            <button
              onClick={() => void copySetupPrompt()}
              className="mt-5 border border-rule px-4 py-2 text-sm font-semibold text-ink transition-colors hover:border-ink"
            >
              {copiedSetupPrompt ? "Copied" : "Copy setup prompt"}
            </button>
            <div className="mt-5 border border-rule bg-paper">
              <div className="flex items-center justify-between gap-3 border-b border-rule px-3 py-2">
                <span className="font-mono text-xs text-graphite">Install skill</span>
                <button
                  aria-label="Copy skill install command"
                  onClick={() => void copySkillInstallCommand()}
                  className="text-xs font-semibold text-ink transition-colors hover:text-signal"
                >
                  {copiedSkillInstall ? "Copied" : "Copy"}
                </button>
              </div>
              <pre className="overflow-x-auto px-3 py-3 font-mono text-[12px] leading-6 text-ink">
                {SKILL_INSTALL_COMMAND}
              </pre>
            </div>
          </div>
          <pre className="max-h-[420px] overflow-auto border border-rule bg-paper px-4 py-4 font-mono text-[12px] leading-6 text-ink">
            {AGENT_SETUP_PROMPT}
          </pre>
        </div>
      </section>

      <section className="border-t border-rule">
        <div className="mx-auto flex max-w-5xl flex-col gap-5 px-5 py-12 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="mb-2 text-2xl font-semibold text-ink">
              Create your workspace key.
            </h2>
            <p className="text-sm text-graphite-strong">
              Use a key from your own deployment, then publish from any agent.
            </p>
          </div>
          <a
            href="#api-key"
            onClick={() => trackCta("bottom", "api_key")}
            className="w-fit bg-signal px-5 py-3 text-sm font-semibold text-signal-ink hover:bg-signal/90 transition-colors"
          >
            Generate API key
          </a>
        </div>
      </section>
    </main>
  );
}
