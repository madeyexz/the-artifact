"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { captureAnalyticsEvent } from "@/lib/analytics/client";

const SITE_URL =
  process.env.NEXT_PUBLIC_CONVEX_SITE_URL ??
  "https://your-site.convex.site";

/* ─── Typewriter ─── */
function Typewriter({ text, speed = 80 }: { text: string; speed?: number }) {
  const [displayed, setDisplayed] = useState("");
  const [done, setDone] = useState(false);
  useEffect(() => {
    let i = 0;
    const iv = setInterval(() => {
      i++;
      setDisplayed(text.slice(0, i));
      if (i >= text.length) {
        clearInterval(iv);
        setDone(true);
      }
    }, speed);
    return () => clearInterval(iv);
  }, [text, speed]);
  return (
    <span className="relative inline-block text-left">
      <span className="sr-only">{text}</span>
      <span className="invisible whitespace-pre-wrap">{text}</span>
      <span className="absolute top-0 left-0 right-0 whitespace-pre-wrap">
        {displayed}
        <span
          className={`inline-block w-[2px] h-[0.85em] bg-site-blue align-middle ml-0.5 ${done ? "animate-blink" : ""}`}
          aria-hidden="true"
        />
      </span>
    </span>
  );
}

/* ─── Dot ─── */
function Dot({ color = "green" }: { color?: "green" | "blue" | "amber" }) {
  const c = {
    green: "bg-site-green shadow-[0_0_6px_rgba(52,211,153,0.6)]",
    blue: "bg-site-blue shadow-[0_0_6px_rgba(59,130,246,0.6)]",
    amber: "bg-site-amber shadow-[0_0_6px_rgba(245,158,11,0.6)]",
  };
  return <span className={`inline-block h-1.5 w-1.5 rounded-full ${c[color]}`} />;
}

/* ─── Copy button ─── */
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
          setTimeout(() => setCopied(false), 2000);
        } catch {
          // Ignore clipboard failures.
        }
      }}
      className="flex items-center gap-1.5 px-3 py-1.5 bg-site-bg-card hover:bg-site-border text-site-text-muted hover:text-site-text text-xs font-mono rounded border border-site-border transition-all duration-200"
    >
      {copied ? (
        <>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-site-green">
            <polyline points="20 6 9 17 4 12" />
          </svg>
          copied
        </>
      ) : (
        <>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
          copy
        </>
      )}
    </button>
  );
}

/* ─── Syntax-highlighted shell code ─── */
const S = {
  cmd: "text-site-green",
  flag: "text-site-text",
  str: "text-site-amber",
  url: "text-site-cyan",
  comment: "text-site-text-dim italic",
  method: "text-site-blue-bright font-bold",
  html: "text-site-green/80",
  tag: "text-site-blue-bright",
  attr: "text-site-amber",
  dim: "text-site-text-dim",
  key: "text-site-blue-bright",
  val: "text-site-amber",
  num: "text-site-green",
  brace: "text-site-text-muted",
};

/* ─── Terminal wrapper ─── */
function Terminal({
  title,
  copyText,
  children,
}: {
  title: string;
  copyText: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-site-border bg-site-bg-elevated overflow-hidden">
      <div className="flex items-center gap-3 px-4 py-2 bg-site-bg-card border-b border-site-border">
        <div className="flex gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500/60" />
          <span className="w-2.5 h-2.5 rounded-full bg-site-amber/60" />
          <span className="w-2.5 h-2.5 rounded-full bg-site-green/60" />
        </div>
        <span className="text-xs font-mono text-site-text-dim">{title}</span>
        <div className="ml-auto">
          <CopyButton text={copyText} />
        </div>
      </div>
      <pre className="p-4 font-mono text-xs leading-relaxed overflow-x-auto">
        {children}
      </pre>
    </div>
  );
}

/* ─── Metric card with sparkline ─── */
function MetricCard({
  label,
  value,
  unit,
  change,
  spark,
}: {
  label: string;
  value: string;
  unit: string;
  change: string;
  spark: number[];
}) {
  const max = Math.max(...spark);
  const min = Math.min(...spark);
  const range = max - min || 1;
  const points = spark
    .map(
      (v, i) =>
        `${(i / (spark.length - 1)) * 100},${100 - ((v - min) / range) * 80}`
    )
    .join(" ");
  return (
    <div className="rounded-lg border border-site-border bg-site-bg-card p-4 hover:border-site-blue/30 transition-all duration-300">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] font-sans uppercase tracking-wider text-site-text-dim">
          {label}
        </span>
        <span className="text-[10px] font-sans text-site-green">{change}</span>
      </div>
      <div className="flex items-baseline gap-1.5 mb-3">
        <span className="text-2xl font-bold font-sans text-site-text">
          {value}
        </span>
        <span className="text-xs text-site-text-dim font-sans">{unit}</span>
      </div>
      <svg
        viewBox="0 0 100 100"
        className="w-full h-8 overflow-visible"
        preserveAspectRatio="none"
      >
        <polyline
          fill="none"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points}
          vectorEffect="non-scaling-stroke"
          className="stroke-site-blue"
        />
        <polyline
          fill="url(#sg)"
          stroke="none"
          points={`0,100 ${points} 100,100`}
        />
        <defs>
          <linearGradient id="sg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#3B82F6" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}

/* ─── SVG Icons ─── */
const IconBolt = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M10 2L4 10h5l-1 6 6-8H9l1-6z" />
  </svg>
);
const IconShield = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M9 2L3 5v4c0 3.5 2.5 6.5 6 7.5 3.5-1 6-4 6-7.5V5L9 2z" />
    <path d="M6.5 9l2 2 3.5-3.5" />
  </svg>
);
const IconCode = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M6 5L2 9l4 4M12 5l4 4-4 4" />
  </svg>
);
const IconGlobe = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="9" cy="9" r="7" />
    <path d="M2 9h14M9 2c2.5 2.5 3.5 5 3.5 7s-1 4.5-3.5 7c-2.5-2.5-3.5-5-3.5-7s1-4.5 3.5-7z" />
  </svg>
);

/* ─── Raw text for copy buttons ─── */
const deployCmdRaw = `curl -X POST ${SITE_URL}/v1/artifacts \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: text/html" \\
  -d '<html>
    <body>
      <h1>Hello from my agent!</h1>
      <p>Deployed at $(date)</p>
    </body>
  </html>'`;

const updateCmdRaw = `curl -X PUT ${SITE_URL}/v1/artifacts/art_7kx9m2 \\
  -H "Authorization: Bearer your_artifact_api_key" \\
  -H "Content-Type: text/html" \\
  -d '<html>
    <body>
      <h1>Updated content!</h1>
      <p>Version 2 — same URL, new content.</p>
    </body>
  </html>'`;

const manageCmdRaw = `# List all artifacts
curl ${SITE_URL}/v1/artifacts \\
  -H "Authorization: Bearer your_artifact_api_key"

# Delete an artifact
curl -X DELETE ${SITE_URL}/v1/artifacts/art_7kx9m2 \\
  -H "Authorization: Bearer your_artifact_api_key"`;

const quickCurlRaw = `curl -X POST ${SITE_URL}/v1/artifacts -H "Authorization: Bearer your_artifact_api_key" -H "Content-Type: text/html" -d '<html><body><h1>Hello!</h1></body></html>'`;

/* ─── Showcase Tabs ─── */
function ShowcaseTabs() {
  const [activeTab, setActiveTab] = useState(0);
  const tabs = [
    { id: "deploy", label: "Deploy", icon: <IconBolt className="w-4 h-4" /> },
    { id: "update", label: "Update", icon: <IconCode className="w-4 h-4" /> },
    { id: "manage", label: "Manage", icon: <IconGlobe className="w-4 h-4" /> },
  ];

  return (
    <div>
      <div className="flex gap-1 p-1 rounded-lg bg-site-bg-card border border-site-border mb-6">
        {tabs.map((tab, i) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(i)}
            className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-md text-xs font-sans transition-all duration-200 ${
              i === activeTab
                ? "bg-site-blue/15 text-site-blue-bright border border-site-blue/30 shadow-[0_0_15px_rgba(59,130,246,0.1)]"
                : "text-site-text-muted hover:text-site-text hover:bg-site-bg-elevated border border-transparent"
            }`}
          >
            <span>{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-site-border bg-site-bg-card/60 backdrop-blur-sm overflow-hidden">
        {/* Deploy Tab */}
        {activeTab === 0 && (
          <div className="p-6">
            <div className="flex items-center gap-2 mb-1">
              <Dot color="green" />
              <span className="text-[10px] font-sans uppercase tracking-widest text-site-green">
                one request &middot; one live url
              </span>
            </div>
            <div className="bg-site-bg rounded-xl border border-site-border p-5 mt-4 space-y-5">
              <div>
                <div className="text-sm font-sans text-site-text font-semibold mb-1">
                  Deploy raw HTML instantly
                </div>
                <div className="text-xs font-sans text-site-text-muted">
                  Send HTML in the request body. Get a public URL back in milliseconds.
                </div>
              </div>

              <Terminal title="terminal" copyText={deployCmdRaw}>
                <span className={S.cmd}>curl</span> <span className={S.flag}>-X</span> <span className={S.method}>POST</span> <span className={S.url}>{SITE_URL}/v1/artifacts</span> \{"\n"}
                {"  "}<span className={S.flag}>-H</span> <span className={S.str}>&quot;Authorization: Bearer your_artifact_api_key&quot;</span> \{"\n"}
                {"  "}<span className={S.flag}>-H</span> <span className={S.str}>&quot;Content-Type: text/html&quot;</span> \{"\n"}
                {"  "}<span className={S.flag}>-d</span> <span className={S.str}>&apos;</span><span className={S.tag}>&lt;html&gt;</span>{"\n"}
                {"    "}<span className={S.tag}>&lt;body&gt;</span>{"\n"}
                {"      "}<span className={S.tag}>&lt;h1&gt;</span><span className={S.html}>Hello from my agent!</span><span className={S.tag}>&lt;/h1&gt;</span>{"\n"}
                {"      "}<span className={S.tag}>&lt;p&gt;</span><span className={S.html}>Deployed at $(date)</span><span className={S.tag}>&lt;/p&gt;</span>{"\n"}
                {"    "}<span className={S.tag}>&lt;/body&gt;</span>{"\n"}
                {"  "}<span className={S.tag}>&lt;/html&gt;</span><span className={S.str}>&apos;</span>
              </Terminal>

              {/* Response */}
              <div className="rounded-lg border border-site-green/20 bg-site-green/5 p-4">
                <div className="text-xs font-sans text-site-green font-semibold flex items-center gap-2 mb-3">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  Response — 200 OK
                </div>
                <pre className="font-mono text-xs leading-relaxed">
                  <span className={S.brace}>{"{"}</span>{"\n"}
                  {"  "}<span className={S.key}>&quot;id&quot;</span>: <span className={S.val}>&quot;art_7kx9m2&quot;</span>,{"\n"}
                  {"  "}<span className={S.key}>&quot;url&quot;</span>: <span className={S.val}>&quot;{SITE_URL}/a/art_7kx9m2&quot;</span>,{"\n"}
                  {"  "}<span className={S.key}>&quot;createdAt&quot;</span>: <span className={S.val}>&quot;2026-03-21T09:15:00Z&quot;</span>,{"\n"}
                  {"  "}<span className={S.key}>&quot;expiresAt&quot;</span>: <span className={S.val}>&quot;2026-03-22T09:15:00Z&quot;</span>{"\n"}
                  <span className={S.brace}>{"}"}</span>
                </pre>
              </div>

              <div className="text-[10px] font-sans text-site-text-dim">
                Artifact is live immediately at the returned URL
              </div>
            </div>
          </div>
        )}

        {/* Update Tab */}
        {activeTab === 1 && (
          <div className="p-6">
            <div className="flex items-center gap-2 mb-1">
              <Dot color="blue" />
              <span className="text-[10px] font-sans uppercase tracking-widest text-site-blue">
                same url &middot; new content
              </span>
            </div>
            <div className="bg-site-bg rounded-xl border border-site-border p-5 mt-4 space-y-5">
              <div>
                <div className="text-sm font-sans text-site-text font-semibold mb-1">
                  Update in place
                </div>
                <div className="text-xs font-sans text-site-text-muted">
                  PUT new HTML to the same artifact ID. The URL stays the same, content updates instantly.
                </div>
              </div>

              <Terminal title="terminal" copyText={updateCmdRaw}>
                <span className={S.cmd}>curl</span> <span className={S.flag}>-X</span> <span className={S.method}>PUT</span> <span className={S.url}>{SITE_URL}/v1/artifacts/art_7kx9m2</span> \{"\n"}
                {"  "}<span className={S.flag}>-H</span> <span className={S.str}>&quot;Authorization: Bearer your_artifact_api_key&quot;</span> \{"\n"}
                {"  "}<span className={S.flag}>-H</span> <span className={S.str}>&quot;Content-Type: text/html&quot;</span> \{"\n"}
                {"  "}<span className={S.flag}>-d</span> <span className={S.str}>&apos;</span><span className={S.tag}>&lt;html&gt;</span>{"\n"}
                {"    "}<span className={S.tag}>&lt;body&gt;</span>{"\n"}
                {"      "}<span className={S.tag}>&lt;h1&gt;</span><span className={S.html}>Updated content!</span><span className={S.tag}>&lt;/h1&gt;</span>{"\n"}
                {"      "}<span className={S.tag}>&lt;p&gt;</span><span className={S.html}>Version 2 — same URL, new content.</span><span className={S.tag}>&lt;/p&gt;</span>{"\n"}
                {"    "}<span className={S.tag}>&lt;/body&gt;</span>{"\n"}
                {"  "}<span className={S.tag}>&lt;/html&gt;</span><span className={S.str}>&apos;</span>
              </Terminal>

              <div className="rounded-lg border border-site-blue/20 bg-site-blue/5 p-4 space-y-2">
                <div className="text-xs font-sans text-site-blue font-semibold">
                  How it works
                </div>
                <div className="text-xs font-sans text-site-text leading-relaxed space-y-1">
                  <p>
                    <span className="text-site-green font-bold">Same URL</span>{" "}
                    — visitors see the new content immediately
                  </p>
                  <p>
                    <span className="text-site-blue font-bold">Versioned</span>{" "}
                    — each update is a new version under the hood
                  </p>
                  <p>
                    <span className="text-site-amber font-bold">Atomic</span>{" "}
                    — the switch from old to new is instant, no downtime
                  </p>
                </div>
              </div>

              <div className="text-[10px] font-sans text-site-text-dim">
                Perfect for agent-generated reports, dashboards, and previews
              </div>
            </div>
          </div>
        )}

        {/* Manage Tab */}
        {activeTab === 2 && (
          <div className="p-6">
            <div className="flex items-center gap-2 mb-1">
              <Dot color="amber" />
              <span className="text-[10px] font-sans uppercase tracking-widest text-site-amber">
                full crud &middot; rest api
              </span>
            </div>
            <div className="bg-site-bg rounded-xl border border-site-border p-5 mt-4 space-y-5">
              <div>
                <div className="text-sm font-sans text-site-text font-semibold mb-1">
                  Full lifecycle management
                </div>
                <div className="text-xs font-sans text-site-text-muted">
                  List, inspect, and delete artifacts programmatically. Every operation is a single API call.
                </div>
              </div>

              <Terminal title="terminal" copyText={manageCmdRaw}>
                <span className={S.comment}># List all artifacts</span>{"\n"}
                <span className={S.cmd}>curl</span> <span className={S.url}>{SITE_URL}/v1/artifacts</span> \{"\n"}
                {"  "}<span className={S.flag}>-H</span> <span className={S.str}>&quot;Authorization: Bearer your_artifact_api_key&quot;</span>{"\n"}
                {"\n"}
                <span className={S.comment}># Delete an artifact</span>{"\n"}
                <span className={S.cmd}>curl</span> <span className={S.flag}>-X</span> <span className={S.method}>DELETE</span> <span className={S.url}>{SITE_URL}/v1/artifacts/art_7kx9m2</span> \{"\n"}
                {"  "}<span className={S.flag}>-H</span> <span className={S.str}>&quot;Authorization: Bearer your_artifact_api_key&quot;</span>
              </Terminal>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  { method: "GET", path: "/v1/artifacts", desc: "List all artifacts", color: "text-site-green" },
                  { method: "GET", path: "/v1/artifacts/:id", desc: "Get artifact details", color: "text-site-blue" },
                  { method: "DELETE", path: "/v1/artifacts/:id", desc: "Remove an artifact", color: "text-red-400" },
                ].map((ep) => (
                  <div key={ep.path + ep.method} className="rounded-lg border border-site-border bg-site-bg-elevated p-3">
                    <div className="text-[10px] font-mono text-site-text-dim mb-1">
                      <span className={`font-bold ${ep.color}`}>{ep.method}</span>{" "}
                      {ep.path}
                    </div>
                    <div className="text-xs font-sans text-site-text-muted">{ep.desc}</div>
                  </div>
                ))}
              </div>

              <div className="text-[10px] font-sans text-site-text-dim">
                All endpoints require Bearer token authentication
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Nav ─── */
function Nav() {
  return (
    <nav className="sticky top-0 z-50 border-b border-site-border bg-site-bg/80 backdrop-blur-md">
      <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Image src="/favicon-4-deploy.svg" alt="my-site.io" width={24} height={24} />
          <span className="font-sans font-bold text-sm text-site-text">
            my-site.io
          </span>
          <span className="text-[10px] font-sans text-site-text-dim ml-1 px-1.5 py-0.5 border border-site-border rounded">
            beta
          </span>
        </div>
        <div className="hidden md:flex items-center gap-6 text-xs font-sans text-site-text-muted">
          <Link href="/docs" className="hover:text-site-text transition-colors">docs</Link>
          <Link href="/dashboard" className="hover:text-site-text transition-colors">dashboard</Link>
          <a href="#pricing" className="hover:text-site-text transition-colors">pricing</a>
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
          className="flex items-center gap-1.5 rounded-md bg-site-blue text-white px-4 py-1.5 text-xs font-sans font-medium hover:bg-site-blue-bright hover:shadow-[0_0_20px_rgba(59,130,246,0.3)] transition-all duration-200"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/></svg>
          Sign in with GitHub
        </Link>
      </div>
    </nav>
  );
}

/* ═══════════════════════════════════════════ */
/*                LANDING PAGE                */
/* ═══════════════════════════════════════════ */

export default function LandingPage() {
  return (
    <main className="flex flex-col min-h-screen bg-site-bg text-site-text relative overflow-hidden">
      <Nav />

      {/* ── HERO ── */}
      <section className="relative px-6 pt-20 pb-20 md:pt-28 md:pb-28 overflow-hidden">
        <div className="absolute inset-0">
          <Image src="/hero-bg.png" alt="" fill className="object-cover opacity-30" />
          <div className="absolute inset-0 bg-gradient-to-b from-site-bg/60 via-site-bg/40 to-site-bg" />
          <div className="absolute inset-0 bg-gradient-to-r from-site-bg/80 via-transparent to-site-bg/80" />
        </div>

        <div className="relative z-10 max-w-5xl mx-auto w-full text-center">
          <div className="inline-flex items-center rounded-full border border-site-blue/30 bg-site-blue/10 backdrop-blur-sm px-4 py-1.5 text-xs font-sans text-site-blue-bright mb-8 gap-2">
            <Dot color="blue" />
            <span>built for AI agents & dev tools</span>
          </div>

          <h1
            className="text-4xl md:text-7xl font-bold tracking-tight mb-6 font-sans leading-[1.15] pb-2"
            style={{
              background: "linear-gradient(180deg, #ffffff, #a1a1aa)",
              backgroundClip: "text",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
            }}
          >
            From agent output to shareable link in one request
          </h1>

          <p className="text-lg md:text-xl text-site-text-muted max-w-2xl mx-auto leading-relaxed mb-10">
            <Typewriter text="One-request static hosting for agents. No git push. No build step. No deploy pipeline. Just HTML in, public URL out." speed={30} />
          </p>

          <div className="flex justify-center gap-4 mb-14">
            <Link
              href="/auth"
              onClick={() =>
                captureAnalyticsEvent("landing_cta_clicked", {
                  source_surface: "landing",
                  cta_location: "hero_primary",
                  destination: "auth",
                })
              }
              className="group rounded-lg bg-site-blue text-white px-8 py-3.5 text-sm font-sans font-medium transition-all duration-200 hover:bg-site-blue-bright hover:shadow-[0_0_40px_rgba(59,130,246,0.35)]"
            >
              Deploy Your First Page
            </Link>
            <Link
              href="/docs"
              onClick={() =>
                captureAnalyticsEvent("landing_cta_clicked", {
                  source_surface: "landing",
                  cta_location: "hero_secondary",
                  destination: "docs",
                })
              }
              className="rounded-lg bg-site-bg-card/80 backdrop-blur-sm text-site-text border border-site-border px-8 py-3.5 text-sm font-sans font-medium transition-all duration-200 hover:border-site-text-dim hover:text-white"
            >
              Read the Docs &rarr;
            </Link>
          </div>

          {/* Mini terminal demo */}
          <div className="max-w-2xl mx-auto">
            <div className="rounded-lg border border-site-border bg-site-bg-elevated/80 backdrop-blur-sm overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-2 bg-site-bg-card/80 border-b border-site-border">
                <div className="flex gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-red-500/60" />
                  <span className="w-2 h-2 rounded-full bg-site-amber/60" />
                  <span className="w-2 h-2 rounded-full bg-site-green/60" />
                </div>
                <span className="text-[10px] font-mono text-site-text-dim">terminal</span>
              </div>
              <div className="p-4 font-mono text-xs leading-relaxed">
                <div className="text-site-text-muted mb-2">
                  <span className={S.cmd}>curl</span> <span className={S.flag}>-X</span> <span className={S.method}>POST</span> <span className={S.url}>/v1/artifacts</span> <span className={S.flag}>-d</span> <span className={S.str}>&apos;&lt;h1&gt;Hello!&lt;/h1&gt;&apos;</span>
                </div>
                <div className="text-site-green">
                  <span className={S.brace}>{"{"}</span> <span className={S.key}>&quot;url&quot;</span>: <span className={S.val}>&quot;https://artifact.example/a/art_7kx9m2&quot;</span> <span className={S.brace}>{"}"}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ── */}
      <section className="px-6 py-16 w-full border-t border-site-border">
        <div className="max-w-5xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
            <div>
              <p className="text-[10px] font-sans uppercase tracking-widest text-site-blue mb-3">
                how it works
              </p>
              <h2 className="text-2xl md:text-3xl font-bold font-sans text-site-text mb-4">
                One POST.<br />One Live URL.
              </h2>
              <p className="text-site-text-muted leading-relaxed mb-6">
                Built for AI agents, CI workflows, and developer tools. No build
                step, no deploy pipeline. Just send HTML and get a public URL
                back in milliseconds.
              </p>
              <div className="space-y-3">
                {[
                  { icon: <IconBolt className="w-4 h-4 text-site-blue" />, text: "Instant deploy — no build step" },
                  { icon: <IconShield className="w-4 h-4 text-site-blue" />, text: "API key auth, sandboxed serving" },
                  { icon: <IconCode className="w-4 h-4 text-site-blue" />, text: "Full CRUD via REST API" },
                  { icon: <IconGlobe className="w-4 h-4 text-site-blue" />, text: "Public URLs, isolated origins" },
                ].map((item, i) => (
                  <div key={i} className="flex items-center gap-3 text-sm text-site-text-muted font-sans">
                    {item.icon}
                    <span>{item.text}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="relative">
              <div className="absolute -inset-4 bg-site-blue/5 rounded-2xl blur-2xl" />
              <Image
                src="/feature-illustration.png"
                alt="HTML deployment to live URL"
                width={1024}
                height={1024}
                className="relative rounded-xl border border-site-border shadow-[0_0_40px_rgba(59,130,246,0.1)]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ── QUICK DEPLOY ── */}
      <section className="px-6 py-20 w-full border-t border-site-border bg-site-bg-elevated/30">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <p className="text-[10px] font-sans uppercase tracking-widest text-site-blue mb-2">
              deploy in seconds
            </p>
            <h2 className="text-2xl md:text-3xl font-bold font-sans text-site-text mb-3">
              From Curl to Live
            </h2>
            <p className="text-site-text-muted max-w-xl mx-auto">
              A single API call is all you need. No setup, no configuration.
            </p>
          </div>

          {/* Quick curl example */}
          <div className="max-w-3xl mx-auto mb-10">
            <div className="rounded-lg border border-site-border bg-site-bg overflow-hidden">
              <div className="flex items-center gap-3 px-4 py-2 bg-site-bg-card border-b border-site-border">
                <div className="flex gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500/60" />
                  <span className="w-2.5 h-2.5 rounded-full bg-site-amber/60" />
                  <span className="w-2.5 h-2.5 rounded-full bg-site-green/60" />
                </div>
                <span className="text-xs font-mono text-site-text-dim">terminal</span>
                <div className="ml-auto">
                  <CopyButton text={quickCurlRaw} />
                </div>
              </div>
              <pre className="p-5 font-mono text-sm leading-relaxed">
                <span className={S.cmd}>curl</span> <span className={S.flag}>-X</span> <span className={S.method}>POST</span> <span className={S.url}>{SITE_URL}/v1/artifacts</span> \{"\n"}
                {"  "}<span className={S.flag}>-H</span> <span className={S.str}>&quot;Authorization: Bearer your_artifact_api_key&quot;</span> \{"\n"}
                {"  "}<span className={S.flag}>-H</span> <span className={S.str}>&quot;Content-Type: text/html&quot;</span> \{"\n"}
                {"  "}<span className={S.flag}>-d</span> <span className={S.str}>&apos;</span><span className={S.tag}>&lt;html&gt;&lt;body&gt;&lt;h1&gt;</span><span className={S.html}>Hello!</span><span className={S.tag}>&lt;/h1&gt;&lt;/body&gt;&lt;/html&gt;</span><span className={S.str}>&apos;</span>
              </pre>
            </div>
            <p className="text-sm text-site-text-dim mt-3 text-center font-sans">
              Returns{" "}
              <code className="font-mono bg-site-bg-card px-1.5 py-0.5 rounded text-xs border border-site-border">
                {'{ "id": "abc123", "url": "https://..." }'}
              </code>
            </p>
          </div>

          {/* Metric cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <MetricCard label="Deploy Time" value="<50" unit="ms" change="p99" spark={[45, 38, 42, 35, 40, 32, 44, 48]} />
            <MetricCard label="Uptime" value="99.9" unit="%" change="30d" spark={[99.9, 99.95, 99.99, 99.9, 99.95, 99.99, 99.9, 99.95]} />
            <MetricCard label="Artifacts" value="12.4k" unit="total" change="↑ 23%" spark={[8200, 9100, 9500, 10200, 10800, 11400, 11900, 12400]} />
            <MetricCard label="API Latency" value="28" unit="ms" change="avg" spark={[32, 30, 28, 35, 25, 27, 30, 28]} />
          </div>
        </div>
      </section>

      {/* ── INTERACTIVE SHOWCASE ── */}
      <section className="px-6 py-20 w-full border-t border-site-border">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-14">
            <p className="text-[10px] font-sans uppercase tracking-widest text-site-blue mb-2">
              full api surface
            </p>
            <h2 className="text-2xl md:text-3xl font-bold font-sans mb-3 text-site-text">
              API Showcase
            </h2>
            <p className="text-site-text-muted max-w-2xl mx-auto">
              Create, update, and manage artifacts with simple REST calls. Every operation is a single request.
            </p>
          </div>
          <ShowcaseTabs />
        </div>
      </section>

      {/* ── PRICING ── */}
      <section id="pricing" className="px-6 py-20 w-full border-t border-site-border bg-site-bg-elevated/30">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <p className="text-[10px] font-sans uppercase tracking-widest text-site-blue mb-2">pricing</p>
            <h2 className="text-2xl md:text-3xl font-bold font-sans text-site-text mb-3">Simple Pricing</h2>
            <p className="text-site-text-muted">Start free. Upgrade when you need more.</p>
          </div>

          <div className="grid md:grid-cols-2 gap-6 max-w-3xl mx-auto">
            {/* Free Plan */}
            <div className="rounded-xl border border-site-border bg-site-bg-card p-8 hover:border-site-text-dim/30 transition-all duration-300">
              <h3 className="text-lg font-semibold text-site-text mb-1">Free</h3>
              <div className="mb-6">
                <span className="text-4xl font-bold text-site-text">$0</span>
                <span className="text-site-text-muted ml-1 text-sm">/mo</span>
              </div>
              <div className="space-y-3 text-sm text-site-text-muted mb-8">
                {["3 active artifacts", "24-hour artifact expiry", "60 API requests/min"].map((f) => (
                  <div key={f} className="flex items-center gap-2">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-site-text-dim shrink-0">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    <span>{f}</span>
                  </div>
                ))}
              </div>
              <Link
                href="/auth"
                onClick={() =>
                  captureAnalyticsEvent("landing_cta_clicked", {
                    source_surface: "landing",
                    cta_location: "pricing_free",
                    destination: "auth",
                  })
                }
                className="block w-full text-center border border-site-border text-site-text-muted px-6 py-3 rounded-lg text-sm font-medium hover:bg-site-bg-elevated hover:text-site-text transition-all duration-200"
              >
                Get Started
              </Link>
            </div>

            {/* Pro Plan */}
            <div className="rounded-xl border-2 border-site-blue/50 bg-site-bg-card p-8 relative shadow-[0_0_30px_rgba(59,130,246,0.08)] hover:shadow-[0_0_40px_rgba(59,130,246,0.15)] transition-all duration-300">
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-site-blue text-white text-[10px] font-sans font-medium px-3 py-1 rounded-full">
                recommended
              </div>
              <h3 className="text-lg font-semibold text-site-text mb-1">Pro</h3>
              <div className="mb-6">
                <span className="text-4xl font-bold text-site-text">$9</span>
                <span className="text-site-text-muted ml-1 text-sm">/mo</span>
              </div>
              <div className="space-y-3 text-sm text-site-text-muted mb-8">
                {["Unlimited active artifacts", "No automatic expiry", "120 API requests/min"].map((f) => (
                  <div key={f} className="flex items-center gap-2">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-site-blue shrink-0">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    <span>{f}</span>
                  </div>
                ))}
              </div>
              <Link
                href="/auth"
                onClick={() =>
                  captureAnalyticsEvent("landing_cta_clicked", {
                    source_surface: "landing",
                    cta_location: "pricing_pro",
                    destination: "auth",
                  })
                }
                className="block w-full text-center bg-site-blue text-white px-6 py-3 rounded-lg text-sm font-medium hover:bg-site-blue-bright hover:shadow-[0_0_20px_rgba(59,130,246,0.3)] transition-all duration-200"
              >
                Upgrade to Pro
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── BOTTOM CTA ── */}
      <section className="px-6 py-20 w-full border-t border-site-border">
        <div className="max-w-4xl mx-auto text-center">
          <p className="text-[10px] font-sans uppercase tracking-widest text-site-blue mb-2">ready to ship?</p>
          <h2 className="text-2xl md:text-3xl font-bold font-sans mb-4 text-site-text">Deploy Your First Artifact</h2>
          <p className="text-site-text-muted mb-8">Sign up for free and start hosting in seconds. No credit card required.</p>
          <Link
            href="/auth"
            onClick={() =>
              captureAnalyticsEvent("landing_cta_clicked", {
                source_surface: "landing",
                cta_location: "bottom_cta",
                destination: "auth",
              })
            }
            className="inline-block rounded-lg bg-site-blue text-white px-8 py-3.5 text-sm font-sans font-medium transition-all duration-200 hover:bg-site-blue-bright hover:shadow-[0_0_40px_rgba(59,130,246,0.35)]"
          >
            Get Started Free
          </Link>
        </div>
      </section>
    </main>
  );
}
