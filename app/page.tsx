"use client";

import React, { useState } from "react";
import Link from "next/link";
import { captureAnalyticsEvent } from "@/lib/analytics/client";

const SITE_URL =
  process.env.NEXT_PUBLIC_CONVEX_SITE_URL ?? "https://your-site.convex.site";

/* ──────────────────────────────────────────────────────────────
   Primitives
   ────────────────────────────────────────────────────────────── */

function BrandMark({ size = 14 }: { size?: number }) {
  const inset = Math.max(2, Math.round(size / 5));
  return (
    <span
      aria-hidden="true"
      className="relative inline-block bg-signal shrink-0"
      style={{ width: size, height: size }}
    >
      <span
        className="absolute bg-paper"
        style={{ inset: `${inset}px` }}
      />
    </span>
  );
}

function CopyButton({ text, label = "copy" }: { text: string; label?: string }) {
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
          setTimeout(() => setCopied(false), 2000);
        } catch {
          /* ignore */
        }
      }}
      className="text-meta hover:text-ink transition-colors"
    >
      {copied ? "copied" : label}
    </button>
  );
}

/* Code card — shipping-label frame around a curl / JSON block. */
function CodeCard({
  label,
  copyText,
  children,
}: {
  label: string;
  copyText: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border border-rule bg-surface">
      <div className="flex items-center justify-between border-b border-rule px-4 py-2.5">
        <span className="text-meta">{label}</span>
        <CopyButton text={copyText} />
      </div>
      <pre className="px-5 py-4 font-mono text-[12.5px] leading-[1.75] overflow-x-auto text-ink">
        {children}
      </pre>
    </div>
  );
}

/* Syntax token classes (shell/JSON) using design tokens only. */
const tok = {
  cmd: "text-signal font-semibold",
  flag: "text-graphite",
  method: "text-ink font-semibold",
  url: "text-ink underline decoration-dotted underline-offset-4",
  str: "text-graphite-strong",
  key: "text-graphite",
  val: "text-ink",
  num: "text-ink",
  brace: "text-graphite",
  comment: "text-graphite italic",
  tag: "text-ink",
  html: "text-graphite-strong",
};

/* ──────────────────────────────────────────────────────────────
   Navigation
   ────────────────────────────────────────────────────────────── */

function Nav() {
  return (
    <nav className="sticky top-0 z-50 border-b border-rule bg-paper/85 backdrop-blur-md backdrop-saturate-150">
      <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-3">
          <BrandMark size={16} />
          <span className="font-display text-sm font-extrabold tracking-tight text-ink uppercase">
            my-site.io
          </span>
          <span className="hidden sm:inline text-meta ml-1 px-1.5 py-0.5 border border-rule">
            beta
          </span>
        </Link>
        <div className="hidden md:flex items-center gap-6 text-meta">
          <Link href="/docs" className="text-graphite hover:text-ink transition-colors">
            docs
          </Link>
          <Link href="/dashboard" className="text-graphite hover:text-ink transition-colors">
            dashboard
          </Link>
          <a href="#pricing" className="text-graphite hover:text-ink transition-colors">
            pricing
          </a>
        </div>
        <Link
          href="/auth"
          onClick={() =>
            captureAnalyticsEvent("landing_cta_clicked", {
              source_surface: "landing",
              cta_location: "nav",
              destination: "auth",
            })
          }
          className="inline-flex items-center gap-2 bg-signal text-signal-ink px-4 py-2 text-[13px] font-semibold hover:bg-signal/90 transition-colors"
        >
          Sign in
          <span aria-hidden="true">→</span>
        </Link>
      </div>
    </nav>
  );
}

/* ──────────────────────────────────────────────────────────────
   Metadata strip
   ────────────────────────────────────────────────────────────── */

function MetaStrip() {
  return (
    <div className="border-b border-rule">
      <div className="max-w-6xl mx-auto px-6 py-2.5 flex flex-wrap gap-x-8 gap-y-1.5">
        <span className="text-meta">
          System <span className="text-ink ml-1.5">v1.0</span>
        </span>
        <span className="text-meta">
          Status{" "}
          <span className="inline-flex items-center gap-1.5 ml-1.5">
            <span aria-hidden="true" className="inline-block h-1.5 w-1.5 bg-success" />
            <span className="text-success">Operational</span>
          </span>
        </span>
        <span className="text-meta">
          Region <span className="text-ink ml-1.5">IAD · SFO · FRA</span>
        </span>
        <span className="text-meta hidden md:inline">
          Deploy <span className="text-ink ml-1.5">&lt; 50ms p99</span>
        </span>
        <span className="text-meta hidden md:inline">
          Uptime <span className="text-ink ml-1.5">99.99%</span>
        </span>
      </div>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────
   Section eyebrow
   ────────────────────────────────────────────────────────────── */

function Eyebrow({ n, label }: { n: string; label: string }) {
  return (
    <span className="text-meta">
      § {n} · {label}
    </span>
  );
}

/* ──────────────────────────────────────────────────────────────
   Ticks row
   ────────────────────────────────────────────────────────────── */

function Ticks({ count = 48 }: { count?: number }) {
  return (
    <div className="flex gap-[2px]" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <span
          key={i}
          className={`w-px h-3.5 ${(i + 1) % 5 === 0 ? "bg-graphite" : "bg-rule"}`}
        />
      ))}
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────
   Page
   ────────────────────────────────────────────────────────────── */

const curlArtifactRaw = `curl -X POST ${SITE_URL}/v1/artifacts \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: text/html" \\
  -d '<html><body><h1>Hello!</h1></body></html>'`;

const curlImageRaw = `curl -X POST ${SITE_URL}/v1/images \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: image/png" \\
  --data-binary @./hero.png`;

const curlAppRaw = `curl -X POST ${SITE_URL}/v1/apps \\
  -H "Authorization: Bearer $API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{ "routes": { "/": { "page": { ... } }, "/about": { ... } } }'`;

export default function LandingPage() {
  return (
    <main className="flex flex-col min-h-screen">
      <Nav />
      <MetaStrip />

      {/* ══════════════ HERO ══════════════ */}
      <section className="border-b border-rule">
        <div className="max-w-6xl mx-auto px-6 py-16 md:py-24">
          <div className="grid lg:grid-cols-[1.25fr_1fr] gap-12 lg:gap-16 items-end">
            <div>
              <div className="flex items-center gap-2 mb-8">
                <span aria-hidden="true" className="inline-block h-1.5 w-1.5 bg-signal" />
                <span className="text-meta text-graphite-strong">
                  For consultants · analysts · founders · v1
                </span>
              </div>

              <h1 className="display-hero text-[clamp(40px,8vw,120px)] mb-8">
                Publish<br />what your AI<br />wrote.
              </h1>

              <p className="text-[clamp(17px,1.6vw,22px)] leading-[1.45] text-graphite-strong max-w-[44ch] mb-10">
                Send a link. Look professional. No dev required.
                Claude or ChatGPT writes the report. my-site.io gives you
                the URL to share with your client.
              </p>

              <div className="flex flex-wrap items-center gap-5">
                <Link
                  href="/auth?redirectTo=%2Fdashboard%3Fnext%3Dlaunch-claude"
                  onClick={() =>
                    captureAnalyticsEvent("landing_cta_clicked", {
                      source_surface: "landing",
                      cta_location: "hero_primary",
                      destination: "launch-claude",
                    })
                  }
                  className="group inline-flex items-center gap-2.5 bg-signal text-signal-ink px-5 py-3.5 text-sm font-semibold hover:bg-signal/90 transition-colors"
                >
                  Launch in Claude
                  <span aria-hidden="true" className="transition-transform group-hover:translate-x-1">
                    →
                  </span>
                </Link>
                <Link
                  href="/auth"
                  onClick={() =>
                    captureAnalyticsEvent("landing_cta_clicked", {
                      source_surface: "landing",
                      cta_location: "hero_secondary",
                      destination: "auth",
                    })
                  }
                  className="text-sm font-semibold text-ink border-b border-ink hover:text-signal hover:border-signal transition-colors pb-0.5"
                >
                  Sign in with GitHub
                </Link>
              </div>

              <div className="mt-14 hidden sm:block">
                <Ticks />
              </div>
            </div>

            <aside className="lg:pt-16">
              <CodeCard label="POST /v1/artifacts" copyText={curlArtifactRaw}>
                <span className={tok.cmd}>curl</span>{" "}
                <span className={tok.flag}>-X</span>{" "}
                <span className={tok.method}>POST</span>{" "}
                <span className={tok.url}>{SITE_URL}/v1/artifacts</span>{" "}\
                {"\n  "}
                <span className={tok.flag}>-H</span>{" "}
                <span className={tok.str}>{`"Authorization: Bearer your_artifact_api_key"`}</span>{" "}\
                {"\n  "}
                <span className={tok.flag}>-H</span>{" "}
                <span className={tok.str}>{`"Content-Type: text/html"`}</span>{" "}\
                {"\n  "}
                <span className={tok.flag}>--data-binary</span>{" "}
                <span className={tok.str}>{`"@report.html"`}</span>
                {"\n\n"}
                <span className={tok.comment}>{"<< HTTP/1.1 201 Created"}</span>
                {"\n"}
                <span className={tok.comment}>{"<< Location: "}</span>
                <span className={tok.url}>https://my-site.io/a/7kQ4n2</span>
                {"\n"}
                <span className={tok.comment}>{"<< X-Artifact-Id: art_7kQ4n2fLx3ZpWv"}</span>
                {"\n"}
                <span className={tok.comment}>{"<< X-Size-Bytes: 2457"}</span>
              </CodeCard>

              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1.5">
                <span className="text-meta">
                  Artifact <span className="text-ink ml-1.5">HTML</span>
                </span>
                <span className="text-meta">
                  Size <span className="text-ink ml-1.5">2.4 KB</span>
                </span>
                <span className="text-meta">
                  Latency <span className="text-ink ml-1.5">00:00.03s</span>
                </span>
              </div>
            </aside>
          </div>
        </div>
      </section>

      {/* ══════════════ SECTION 01 · HOW IT WORKS ══════════════ */}
      <section className="border-b border-rule">
        <div className="max-w-6xl mx-auto px-6 py-20">
          <div className="grid md:grid-cols-[1fr_1.5fr] gap-10 md:gap-16 mb-14 items-end">
            <div>
              <div className="mb-5">
                <Eyebrow n="01" label="How it works" />
              </div>
              <h2 className="display-section text-[clamp(32px,5vw,64px)]">
                Paste report.<br />Get URL.<br />Send link.
              </h2>
            </div>
            <p className="text-[17px] leading-[1.55] text-graphite-strong max-w-[52ch]">
              Your AI drafts a proposal, analysis, or report in HTML. Your
              agent calls my-site.io. A stable public URL comes back. You
              paste it into Slack, email, or your client deck. No deploy
              pipeline. No Vercel. No Google Doc.
            </p>
          </div>

          {/* Capability rows — metadata table aesthetic */}
          <div className="border-t border-rule">
            {[
              {
                id: "ART",
                method: "POST",
                path: "/v1/artifacts",
                body: "text/html · application/json",
                desc: "Single-page HTML or a JSON render spec. Returns a public URL.",
              },
              {
                id: "IMG",
                method: "POST",
                path: "/v1/images",
                body: "image/png · jpeg · webp · gif · avif",
                desc: "Binary image upload. Stable /i/:id URL, reusable anywhere.",
              },
              {
                id: "CSV",
                method: "POST",
                path: "/v1/csv-files",
                body: "text/csv",
                desc: "Raw CSV passthrough. Served as-is from /c/:id with permissive CORS.",
              },
              {
                id: "APP",
                method: "POST",
                path: "/v1/apps",
                body: "NextAppSpec (JSON)",
                desc: "Multi-page routed app, SSR with 36 shadcn/ui components.",
              },
              {
                id: "DS",
                method: "POST",
                path: "/v1/datasets",
                body: "application/json",
                desc: "Named workspace datasets. Fetchable from apps and artifacts.",
              },
            ].map((row) => (
              <div key={row.id} className="border-b border-rule">
                {/* Desktop: single 5-column row */}
                <div className="hidden md:grid md:grid-cols-[56px_72px_200px_220px_1fr] gap-x-6 py-5 items-baseline">
                  <div className="text-meta">{row.id}</div>
                  <div className="text-meta text-signal">{row.method}</div>
                  <div className="font-mono text-[13.5px] text-ink">{row.path}</div>
                  <div>
                    <div className="text-meta mb-1">Accepts</div>
                    <div className="text-[13.5px] text-graphite-strong">{row.body}</div>
                  </div>
                  <div>
                    <div className="text-meta mb-1">Purpose</div>
                    <div className="text-[13.5px] text-graphite-strong leading-relaxed">
                      {row.desc}
                    </div>
                  </div>
                </div>

                {/* Mobile: stacked */}
                <div className="md:hidden py-5 space-y-3">
                  <div className="flex items-baseline gap-3 flex-wrap">
                    <span className="text-meta">{row.id}</span>
                    <span className="text-meta text-signal">{row.method}</span>
                    <span className="font-mono text-[13.5px] text-ink break-all">
                      {row.path}
                    </span>
                  </div>
                  <div className="text-[14px] text-graphite-strong leading-relaxed">
                    {row.desc}
                  </div>
                  <div className="text-meta">
                    Accepts <span className="text-ink ml-1">{row.body}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════════ SECTION 02 · JSON-RENDER ══════════════ */}
      <section className="border-b border-rule">
        <div className="max-w-6xl mx-auto px-6 py-20">
          <div className="grid md:grid-cols-[1fr_1.5fr] gap-10 md:gap-16 mb-14 items-end">
            <div>
              <div className="mb-5">
                <Eyebrow n="02" label="Structured input" />
              </div>
              <h2 className="display-section text-[clamp(32px,5vw,64px)]">
                json-render.
              </h2>
            </div>
            <p className="text-[17px] leading-[1.55] text-graphite-strong max-w-[52ch]">
              Skip raw HTML entirely. Send a JSON spec and let the server render
              it to a sanitized page. Allowlisted tags only, no scripts, no
              iframes, no event handlers. Guardrails-first, built for LLMs that
              generate structured output.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            <div className="space-y-4">
              {[
                { key: "SAFE", text: "58 allowlisted HTML tags. Scripts, iframes, event handlers blocked at render time." },
                { key: "FLAT", text: "Flat element tree. No nested HTML strings, no string escaping, no injection surface." },
                { key: "TOKEN", text: "JSON payloads use 40–60% fewer tokens than equivalent HTML for the same output." },
                { key: "CATALOG", text: "Pre-styled component catalog. Card, Table, Tabs, Accordion, Progress, and more." },
              ].map((row) => (
                <div
                  key={row.key}
                  className="grid grid-cols-[72px_1fr] gap-4 border-t border-rule pt-4"
                >
                  <div className="text-meta">{row.key}</div>
                  <div className="text-[14.5px] text-graphite-strong leading-relaxed">
                    {row.text}
                  </div>
                </div>
              ))}
              <div className="pt-4">
                <Link
                  href="/docs#json-render"
                  className="text-sm font-semibold text-ink border-b border-ink hover:text-signal hover:border-signal transition-colors pb-0.5"
                >
                  Read the render spec
                </Link>
              </div>
            </div>

            <CodeCard label="render-spec.json" copyText={`{
  "root": "r",
  "elements": {
    "r": { "type": "Card", "children": ["h", "b"] },
    "h": { "type": "h1", "text": "Q1 report" },
    "b": { "type": "p", "text": "Revenue up 23%." }
  }
}`}>
                <span className={tok.brace}>{"{"}</span>{"\n  "}
                <span className={tok.key}>{`"root"`}</span>: <span className={tok.val}>{`"r"`}</span>,{"\n  "}
                <span className={tok.key}>{`"elements"`}</span>: <span className={tok.brace}>{"{"}</span>{"\n    "}
                <span className={tok.key}>{`"r"`}</span>: <span className={tok.brace}>{"{"}</span> <span className={tok.key}>{`"type"`}</span>: <span className={tok.val}>{`"Card"`}</span>, <span className={tok.key}>{`"children"`}</span>: [<span className={tok.val}>{`"h"`}</span>, <span className={tok.val}>{`"b"`}</span>] <span className={tok.brace}>{"}"}</span>,{"\n    "}
                <span className={tok.key}>{`"h"`}</span>: <span className={tok.brace}>{"{"}</span> <span className={tok.key}>{`"type"`}</span>: <span className={tok.val}>{`"h1"`}</span>, <span className={tok.key}>{`"text"`}</span>: <span className={tok.val}>{`"Q1 report"`}</span> <span className={tok.brace}>{"}"}</span>,{"\n    "}
                <span className={tok.key}>{`"b"`}</span>: <span className={tok.brace}>{"{"}</span> <span className={tok.key}>{`"type"`}</span>: <span className={tok.val}>{`"p"`}</span>, <span className={tok.key}>{`"text"`}</span>: <span className={tok.val}>{`"Revenue up 23%."`}</span> <span className={tok.brace}>{"}"}</span>{"\n  "}
                <span className={tok.brace}>{"}"}</span>{"\n"}
                <span className={tok.brace}>{"}"}</span>
            </CodeCard>
          </div>
        </div>
      </section>

      {/* ══════════════ SECTION 03 · HOSTED ASSETS ══════════════ */}
      <section className="border-b border-rule">
        <div className="max-w-6xl mx-auto px-6 py-20">
          <div className="grid md:grid-cols-[1fr_1.5fr] gap-10 md:gap-16 mb-14 items-end">
            <div>
              <div className="mb-5">
                <Eyebrow n="03" label="Asset composition" />
              </div>
              <h2 className="display-section text-[clamp(32px,5vw,64px)]">
                Upload once.<br />Reuse<br />everywhere.
              </h2>
            </div>
            <p className="text-[17px] leading-[1.55] text-graphite-strong max-w-[52ch]">
              Host binary assets once, then reference their returned URLs inside
              artifact HTML, hosted apps, and datasets. No duplicate uploads.
              No Base64 in your payloads. Stable public links that stay put.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8 items-start">
            <CodeCard label="upload-image.sh" copyText={curlImageRaw}>
              <span className={tok.cmd}>curl</span>{" "}
              <span className={tok.flag}>-X</span>{" "}
              <span className={tok.method}>POST</span>{" "}
              <span className={tok.url}>{SITE_URL}/v1/images</span>{" "}\
              {"\n  "}<span className={tok.flag}>-H</span>{" "}
              <span className={tok.str}>{`"Authorization: Bearer your_artifact_api_key"`}</span>{" "}\
              {"\n  "}<span className={tok.flag}>-H</span>{" "}
              <span className={tok.str}>{`"Content-Type: image/png"`}</span>{" "}\
              {"\n  "}<span className={tok.flag}>--data-binary</span>{" "}
              <span className={tok.str}>@./hero.png</span>
              {"\n\n"}
              <span className={tok.comment}># response</span>
              {"\n"}
              <span className={tok.brace}>{"{"}</span>{"\n  "}
              <span className={tok.key}>{`"id"`}</span>: <span className={tok.val}>{`"img12345"`}</span>,{"\n  "}
              <span className={tok.key}>{`"url"`}</span>: <span className={tok.val}>{`"${SITE_URL}/i/img12345"`}</span>,{"\n  "}
              <span className={tok.key}>{`"contentType"`}</span>: <span className={tok.val}>{`"image/png"`}</span>,{"\n  "}
              <span className={tok.key}>{`"size"`}</span>: <span className={tok.num}>182734</span>{"\n"}
              <span className={tok.brace}>{"}"}</span>
            </CodeCard>

            <div>
              <div className="grid grid-cols-2 divide-x divide-rule border-y border-rule">
                {[
                  { label: "Image", slug: "i/:id", accepts: "PNG · JPEG · WEBP · GIF · AVIF" },
                  { label: "CSV", slug: "c/:id", accepts: "text/csv" },
                  { label: "Dataset", slug: "d/:workspace/:name", accepts: "application/json" },
                  { label: "App", slug: "app/:id", accepts: "NextAppSpec" },
                ].map((cell) => (
                  <div key={cell.slug} className="p-5">
                    <div className="text-meta mb-2">{cell.label}</div>
                    <div className="font-mono text-[13.5px] text-ink mb-3">
                      /{cell.slug}
                    </div>
                    <div className="text-meta mb-1">Accepts</div>
                    <div className="text-[13.5px] text-graphite-strong">
                      {cell.accepts}
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-[14px] text-graphite-strong mt-6 leading-relaxed">
                Every hosted asset gets an immutable ID and a stable public URL.
                Compose them inside artifact HTML, hosted apps, markdown, or
                anywhere a URL goes.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════ SECTION 04 · METRICS ══════════════ */}
      <section className="border-b border-rule">
        <div className="max-w-6xl mx-auto px-6 py-20">
          <div className="grid md:grid-cols-[1fr_1.5fr] gap-10 md:gap-16 mb-14 items-end">
            <div>
              <div className="mb-5">
                <Eyebrow n="04" label="Runtime profile" />
              </div>
              <h2 className="display-section text-[clamp(32px,5vw,64px)]">
                Numbers.<br />Not promises.
              </h2>
            </div>
            <p className="text-[17px] leading-[1.55] text-graphite-strong max-w-[52ch]">
              Serverless edge. Global region routing. Sub-50ms deploys at p99.
              Measured from accepted request to live URL.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 divide-x divide-rule border-y border-rule">
            {[
              { label: "Deploy p99", value: "< 50", unit: "ms" },
              { label: "Uptime (30d)", value: "99.99", unit: "%" },
              { label: "Artifacts served", value: "12.4k", unit: "total" },
              { label: "API latency", value: "28", unit: "ms avg" },
            ].map((m) => (
              <div key={m.label} className="p-6">
                <div className="text-meta mb-3">{m.label}</div>
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-[44px] md:text-[52px] font-extrabold leading-none tracking-tight text-ink tabular-nums">
                    {m.value}
                  </span>
                  <span className="text-meta">{m.unit}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════════ SECTION 05 · MULTI-PAGE APPS ══════════════ */}
      <section className="border-b border-rule">
        <div className="max-w-6xl mx-auto px-6 py-20">
          <div className="grid md:grid-cols-[1fr_1.5fr] gap-10 md:gap-16 mb-14 items-end">
            <div>
              <div className="mb-5">
                <Eyebrow n="05" label="New · Apps v1" />
              </div>
              <h2 className="display-section text-[clamp(32px,5vw,64px)]">
                Multi-page<br />apps.
              </h2>
            </div>
            <p className="text-[17px] leading-[1.55] text-graphite-strong max-w-[52ch]">
              Beyond single pages. Define routes, layouts, metadata, and hosted
              image references in one JSON spec. Server-rendered on Vercel with
              36 shadcn/ui components.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-0 border-y border-rule mb-8">
            {[
              {
                key: "ROUTES",
                body: (
                  <>
                    Define <code className="font-mono text-ink">/</code>,{" "}
                    <code className="font-mono text-ink">/about</code>,{" "}
                    <code className="font-mono text-ink">/products/[slug]</code>.
                    Each route is a server-rendered page with its own metadata.
                  </>
                ),
              },
              {
                key: "COMPONENTS",
                body: (
                  <>
                    36 pre-built shadcn/ui primitives: Card, Table, Tabs, Accordion,
                    Button, Badge, Progress, Form. Zero CSS needed.
                  </>
                ),
              },
              {
                key: "LLM-READY",
                body: (
                  <>
                    Fetch the system prompt at{" "}
                    <code className="font-mono text-ink">/v1/apps/catalog/prompt</code>
                    {" "}and JSON schema at{" "}
                    <code className="font-mono text-ink">/v1/apps/catalog/schema</code>.
                    Feed them to any LLM.
                  </>
                ),
              },
            ].map((col, i) => (
              <div
                key={col.key}
                className={`p-6 ${i < 2 ? "md:border-r border-rule" : ""} ${i < 2 ? "border-b md:border-b-0 border-rule" : ""}`}
              >
                <div className="text-meta mb-3">{col.key}</div>
                <p className="text-[14.5px] text-graphite-strong leading-relaxed">
                  {col.body}
                </p>
              </div>
            ))}
          </div>

          <CodeCard label="POST /v1/apps" copyText={curlAppRaw}>
            <span className={tok.cmd}>curl</span>{" "}
            <span className={tok.flag}>-X</span>{" "}
            <span className={tok.method}>POST</span>{" "}
            <span className={tok.url}>{SITE_URL}/v1/apps</span>{" "}\
            {"\n  "}<span className={tok.flag}>-H</span>{" "}
            <span className={tok.str}>{`"Authorization: Bearer $API_KEY"`}</span>{" "}\
            {"\n  "}<span className={tok.flag}>-H</span>{" "}
            <span className={tok.str}>{`"Content-Type: application/json"`}</span>{" "}\
            {"\n  "}<span className={tok.flag}>-d</span>{" "}
            <span className={tok.str}>{`'{`}</span>
            {"\n    "}<span className={tok.str}>{`"routes": {`}</span>
            {"\n      "}<span className={tok.str}>{`"/": { "page": { ... } },`}</span>
            {"\n      "}<span className={tok.str}>{`"/about": { "page": { ... } }`}</span>
            {"\n    "}<span className={tok.str}>{`}`}</span>
            {"\n  "}<span className={tok.str}>{`}'`}</span>
          </CodeCard>

          <p className="text-meta mt-4">
            Returns{" "}
            <code className="font-mono text-ink ml-1">
              {'{ "id": "...", "url": "https://.../app/...", "routes": ["/", "/about"] }'}
            </code>
          </p>
        </div>
      </section>

      {/* ══════════════ SECTION 06 · PRICING ══════════════ */}
      <section id="pricing" className="border-b border-rule">
        <div className="max-w-6xl mx-auto px-6 py-20">
          <div className="grid md:grid-cols-[1fr_1.5fr] gap-10 md:gap-16 mb-14 items-end">
            <div>
              <div className="mb-5">
                <Eyebrow n="06" label="Pricing" />
              </div>
              <h2 className="display-section text-[clamp(32px,5vw,64px)]">
                Two tiers.<br />No ceremony.
              </h2>
            </div>
            <p className="text-[17px] leading-[1.55] text-graphite-strong max-w-[52ch]">
              Start free. Upgrade when you want to keep artifacts past 24 hours.
              No per-seat pricing, no enterprise tier, no sales call.
            </p>
          </div>

          <div className="grid md:grid-cols-2 border border-rule">
            {/* Free */}
            <div className="p-8 border-b md:border-b-0 md:border-r border-rule">
              <div className="flex items-baseline justify-between mb-6">
                <h3 className="font-display text-[22px] font-extrabold uppercase tracking-tight">
                  Free
                </h3>
                <div className="flex items-baseline gap-1">
                  <span className="font-display text-[48px] font-extrabold leading-none tabular-nums">
                    $0
                  </span>
                  <span className="text-meta">/mo</span>
                </div>
              </div>
              <ul className="space-y-3 mb-8">
                {[
                  "3 active artifacts",
                  "24-hour artifact expiry",
                  "60 API requests/min",
                  "All artifact types: HTML · JSON · Image · CSV · Dataset · App",
                ].map((f) => (
                  <li key={f} className="flex gap-3 text-[14px] text-graphite-strong leading-relaxed">
                    <span className="text-graphite shrink-0 select-none">—</span>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <Link
                href="/auth"
                onClick={() =>
                  captureAnalyticsEvent("landing_cta_clicked", {
                    source_surface: "landing",
                    cta_location: "pricing_free",
                    destination: "auth",
                  })
                }
                className="block w-full text-center border border-rule text-ink px-6 py-3 text-sm font-semibold hover:border-ink transition-colors"
              >
                Get started
              </Link>
            </div>

            {/* Pro */}
            <div className="p-8 bg-surface relative">
              <div className="absolute top-5 right-5 text-meta text-signal">
                Recommended
              </div>
              <div className="flex items-baseline justify-between mb-6">
                <h3 className="font-display text-[22px] font-extrabold uppercase tracking-tight">
                  Pro
                </h3>
                <div className="flex items-baseline gap-1">
                  <span className="font-display text-[48px] font-extrabold leading-none tabular-nums">
                    $9
                  </span>
                  <span className="text-meta">/mo</span>
                </div>
              </div>
              <ul className="space-y-3 mb-8">
                {[
                  "Unlimited active artifacts",
                  "No automatic expiry",
                  "120 API requests/min",
                  "Priority support",
                ].map((f) => (
                  <li key={f} className="flex gap-3 text-[14px] text-graphite-strong leading-relaxed">
                    <span className="text-signal shrink-0 select-none">—</span>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <Link
                href="/auth"
                onClick={() =>
                  captureAnalyticsEvent("landing_cta_clicked", {
                    source_surface: "landing",
                    cta_location: "pricing_pro",
                    destination: "auth",
                  })
                }
                className="block w-full text-center bg-signal text-signal-ink px-6 py-3 text-sm font-semibold hover:bg-signal/90 transition-colors"
              >
                Upgrade to Pro →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════ SECTION 07 · BOTTOM CTA ══════════════ */}
      <section className="border-b border-rule">
        <div className="max-w-6xl mx-auto px-6 py-20 md:py-28">
          <div className="grid md:grid-cols-[1fr_auto] gap-10 md:gap-16 items-end">
            <div>
              <div className="mb-5">
                <Eyebrow n="07" label="Ready to send" />
              </div>
              <h2 className="display-section text-[clamp(40px,7vw,96px)]">
                Publish your<br />first report.
              </h2>
            </div>
            <div className="flex flex-col gap-3">
              <Link
                href="/auth?redirectTo=%2Fdashboard%3Fnext%3Dlaunch-claude"
                onClick={() =>
                  captureAnalyticsEvent("landing_cta_clicked", {
                    source_surface: "landing",
                    cta_location: "bottom_cta",
                    destination: "launch-claude",
                  })
                }
                className="inline-flex items-center gap-2.5 bg-signal text-signal-ink px-6 py-4 text-sm font-semibold hover:bg-signal/90 transition-colors"
              >
                Launch in Claude
                <span aria-hidden="true">→</span>
              </Link>
              <span className="text-meta">Free · No credit card · 3 min setup</span>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
