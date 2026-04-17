import type { Metadata } from "next";
import { ConvexAuthNextjsServerProvider } from "@convex-dev/auth/nextjs/server";
import { Archivo, JetBrains_Mono } from "next/font/google";
import localFont from "next/font/local";
import { AnalyticsProvider } from "@/components/AnalyticsProvider";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import { SiteFooter } from "@/components/SiteFooter";
import { StructuredData } from "@/components/StructuredData";
import "./globals.css";

/* Display — wide industrial grotesk. Cabinet Grotesk targeted in the
   font-family chain; Archivo ships from Google Fonts as the guaranteed
   fallback and carries the freight-stencil feel. */
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800", "900"],
  display: "swap",
});

/* Body / UI — Geist. Sans-serif with tabular figures, developer-friendly
   without the Inter ubiquity. Loaded locally to avoid the Google Fonts
   dependency (Geist hasn't always been there). */
const geist = localFont({
  variable: "--font-geist",
  src: [
    {
      path: "../node_modules/geist/dist/fonts/geist-sans/Geist-Regular.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../node_modules/geist/dist/fonts/geist-sans/Geist-Medium.woff2",
      weight: "500",
      style: "normal",
    },
    {
      path: "../node_modules/geist/dist/fonts/geist-sans/Geist-SemiBold.woff2",
      weight: "600",
      style: "normal",
    },
    {
      path: "../node_modules/geist/dist/fonts/geist-sans/Geist-Bold.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  display: "swap",
});

/* Mono — JetBrains Mono for code, metadata tags, and eyebrows. */
const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});


const SITE = "https://my-site.io";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: {
    default: "my-site.io — Instant HTML Hosting for AI Agents",
    template: "%s | my-site.io",
  },
  description:
    "One curl command to publish any HTML artifact to a public URL. Built for AI agents and developer tools. No git, no build step. HTML in, shareable link out.",
  keywords: [
    "html hosting",
    "artifact hosting",
    "ai agent tools",
    "instant deploy",
    "curl deploy",
    "static hosting api",
    "agent communication",
    "json-render",
    "html to url",
    "developer tools",
  ],
  authors: [{ name: "my-site.io" }],
  creator: "my-site.io",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16.png", sizes: "16x16", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: { url: "/apple-icon.png", sizes: "180x180" },
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: SITE,
    siteName: "my-site.io",
    title: "my-site.io — Instant HTML Hosting for AI Agents",
    description:
      "One curl command to publish any HTML artifact to a public URL. Built for AI agents, CI pipelines, and developer tools.",
  },
  twitter: {
    card: "summary_large_image",
    title: "my-site.io — Instant HTML Hosting for AI Agents",
    description:
      "One curl command to publish any HTML artifact to a public URL. Built for AI agents and developer tools.",
    creator: "@ian_hsiao_tw",
  },
  alternates: {
    canonical: SITE,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${archivo.variable} ${geist.variable} ${jetbrainsMono.variable} antialiased`}
    >
      <body className="min-h-screen flex flex-col font-sans bg-paper text-ink">
        <StructuredData
          data={{
            "@context": "https://schema.org",
            "@type": "WebApplication",
            name: "my-site.io",
            url: "https://my-site.io",
            applicationCategory: "DeveloperApplication",
            operatingSystem: "Any",
            description:
              "Instant HTML hosting for AI agents. One curl command to publish any HTML artifact to a public URL. No git, no build step, no deploy pipeline.",
            offers: {
              "@type": "AggregateOffer",
              lowPrice: "0",
              highPrice: "9",
              priceCurrency: "USD",
              offerCount: "2",
            },
            featureList: [
              "One API call to publish HTML to a public URL",
              "JSON-render support for structured agent output",
              "Sandboxed serving with isolated origins",
              "Full CRUD REST API",
              "Sub-50ms deploy time",
            ],
          }}
        />
        <StructuredData
          data={{
            "@context": "https://schema.org",
            "@type": "Organization",
            name: "my-site.io",
            url: "https://my-site.io",
            logo: "https://my-site.io/icon-512.png",
            sameAs: [
              "https://x.com/ian_hsiao_tw",
            ],
          }}
        />
        <StructuredData
          data={{
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: [
              // Product basics
              {
                "@type": "Question",
                name: "What is my-site.io?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "my-site.io is an instant HTML hosting service built for AI agents and developer tools. You send HTML via a single curl command and get back a public, shareable URL in under 50 milliseconds. No git, no build step, no deploy pipeline.",
                },
              },
              {
                "@type": "Question",
                name: "How do I publish an HTML artifact?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Send a POST request to the /v1/artifacts endpoint with your HTML as the body and your API key in the Authorization header. The response includes a public URL you can share immediately.",
                },
              },
              {
                "@type": "Question",
                name: "What is json-render support?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Instead of sending raw HTML, agents can send a structured JSON spec with predefined components. The server renders it to a full page. This is more token-efficient and less error-prone than generating HTML, making it ideal for AI agents.",
                },
              },
              {
                "@type": "Question",
                name: "Is my-site.io free?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Yes. The free tier includes 3 active artifacts with 24-hour expiry and 60 API requests per minute. The Pro plan at $9/month offers unlimited artifacts with no expiry and 120 requests per minute.",
                },
              },
              // Comparisons
              {
                "@type": "Question",
                name: "How is my-site.io different from GitHub Pages?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "GitHub Pages requires a git repository, CLI setup, and a build/deploy step. my-site.io uses a single curl command — no git, no CLI installation, no build pipeline. It's designed for programmatic publishing by agents and scripts, not manual workflows.",
                },
              },
              {
                "@type": "Question",
                name: "How does my-site.io compare to Vercel or Lovable?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Vercel and Lovable are full app deployment platforms that require build pipelines, framework configuration, and heavier setup. my-site.io is purpose-built for publishing single HTML artifacts instantly — no Next.js app, no build step, no deploy pipeline. It's the lightest path from generated content to a public URL.",
                },
              },
              {
                "@type": "Question",
                name: "How does my-site.io compare to Surge?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Surge requires npm installation and a CLI tool. my-site.io needs only curl — no package installation at all. This makes it more native to AI agents, which can make HTTP requests but shouldn't install npm packages. It also supports structured JSON input, which Surge does not.",
                },
              },
              // Agent use cases
              {
                "@type": "Question",
                name: "Can AI agents like Claude or ChatGPT use my-site.io?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Yes — that's the primary use case. Any agent that can make HTTP requests (via curl, fetch, or an SDK) can publish HTML artifacts and share the resulting URL. It works with Claude Code, ChatGPT, OpenClaw, and any coding agent or CI pipeline that can POST to a REST API.",
                },
              },
              {
                "@type": "Question",
                name: "What can agents use my-site.io for?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Common use cases include publishing PR review summaries as shareable pages, generating formatted documentation or reports, creating visual issue breakdowns, sharing agent-generated analysis with teammates, and forwarding structured output from agent sessions to stakeholders who weren't in the conversation.",
                },
              },
              {
                "@type": "Question",
                name: "Does my-site.io work as an MCP tool?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "my-site.io is a REST API, so any agent framework that supports HTTP requests can integrate it. Since it's just a single POST endpoint, it's trivial to wrap as an MCP tool, a LangChain tool, or any other agent tool format.",
                },
              },
              // Security / trust
              {
                "@type": "Question",
                name: "Is my-site.io secure? Can artifacts run scripts?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Artifacts are served with a Content-Security-Policy sandbox directive that creates browser-level origin isolation, plus X-Frame-Options DENY and nosniff headers. In json-render mode, script tags, iframes, object/embed tags, all event handler attributes (onclick, onerror, etc.), and javascript: URLs are explicitly blocked. Only 58 allowlisted HTML tags are permitted, and the predefined component catalog expands only into those safe elements.",
                },
              },
              {
                "@type": "Question",
                name: "Who can see my published artifacts?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Published artifacts get a unique public URL that anyone with the link can view. Artifacts are not listed in any public directory — they're only accessible if you share the URL. On the free tier, artifacts expire after 24 hours. On Pro, they persist until you delete them.",
                },
              },
            ],
          }}
        />
        <ConvexAuthNextjsServerProvider>
          <ConvexClientProvider>
            <AnalyticsProvider>
              <div className="flex-1">{children}</div>
              <SiteFooter />
            </AnalyticsProvider>
          </ConvexClientProvider>
        </ConvexAuthNextjsServerProvider>
      </body>
    </html>
  );
}
