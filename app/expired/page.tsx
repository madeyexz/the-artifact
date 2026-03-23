import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";

export const metadata = {
  title: "Artifact Expired",
  robots: { index: false, follow: false },
};

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export default function ExpiredPage() {
  return (
    <main className="flex flex-col min-h-screen bg-site-bg text-site-text">
      <PageHeader />

      <section className="flex-1 flex items-center justify-center px-6 py-20 relative overflow-hidden">
        {/* Subtle glow background */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-site-blue/[0.04] rounded-full blur-3xl" />
        </div>

        <div className="relative z-10 max-w-xl w-full text-center">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 rounded-full border border-site-amber/30 bg-site-amber/[0.08] backdrop-blur-sm px-4 py-1.5 text-xs font-sans text-site-amber mb-8">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-site-amber shadow-[0_0_6px_rgba(245,158,11,0.6)]" />
            expired
          </div>

          {/* Headline */}
          <h1
            className="text-3xl md:text-5xl font-bold tracking-tight mb-4 font-sans leading-[1.15]"
            style={{
              background: "linear-gradient(180deg, #ffffff, #a1a1aa)",
              backgroundClip: "text",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
            }}
          >
            This artifact has expired
          </h1>

          <p className="text-base md:text-lg text-site-text-muted leading-relaxed mb-10 max-w-md mx-auto">
            Free-tier artifacts expire after 24 hours. Upgrade to{" "}
            <strong className="text-site-blue-bright font-semibold">Pro</strong>{" "}
            to keep your artifacts live forever.
          </p>

          {/* CTAs */}
          <div className="flex gap-4 justify-center flex-wrap mb-14">
            <Link
              href="/#pricing"
              className="rounded-lg bg-site-blue text-white px-8 py-3.5 text-sm font-sans font-medium transition-all duration-200 hover:bg-site-blue-bright hover:shadow-[0_0_40px_rgba(59,130,246,0.35)]"
            >
              Upgrade to Pro &mdash; $9/mo
            </Link>
            <Link
              href="/"
              className="rounded-lg bg-site-bg-card/80 backdrop-blur-sm text-site-text border border-site-border px-8 py-3.5 text-sm font-sans font-medium transition-all duration-200 hover:border-site-text-dim hover:text-white"
            >
              Learn more &rarr;
            </Link>
          </div>

          {/* Plan comparison */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg mx-auto">
            {/* Free */}
            <div className="rounded-xl border border-site-border bg-site-bg-card p-6 text-left">
              <h3 className="text-sm font-semibold text-site-text mb-4">
                Free
              </h3>
              <ul className="space-y-2.5">
                {[
                  "3 active artifacts",
                  "24-hour expiry",
                  "60 req/min",
                ].map((f) => (
                  <li
                    key={f}
                    className="flex items-center gap-2 text-xs text-site-text-muted"
                  >
                    <CheckIcon className="text-site-text-dim shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>

            {/* Pro */}
            <div className="rounded-xl border-2 border-site-blue/40 bg-site-bg-card p-6 text-left shadow-[0_0_20px_rgba(59,130,246,0.08)]">
              <h3 className="text-sm font-semibold text-site-blue-bright mb-4">
                Pro &mdash; $9/mo
              </h3>
              <ul className="space-y-2.5">
                {[
                  "Unlimited artifacts",
                  "No expiry",
                  "120 req/min",
                ].map((f) => (
                  <li
                    key={f}
                    className="flex items-center gap-2 text-xs text-site-text-muted"
                  >
                    <CheckIcon className="text-site-blue shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
