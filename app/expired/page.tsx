import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";

export const metadata = {
  title: "Artifact Expired",
  robots: { index: false, follow: false },
};

export default function ExpiredPage() {
  return (
    <main className="flex flex-col min-h-screen">
      <PageHeader />

      <section className="flex-1 flex items-center justify-center px-6 py-24">
        <div className="max-w-3xl w-full">
          <div className="flex items-center gap-3 text-meta mb-8">
            <span aria-hidden="true" className="inline-block h-1.5 w-1.5 bg-warning" />
            <span>Status <span className="text-warning ml-1.5">Expired</span></span>
            <span className="ml-4">Plan <span className="text-ink ml-1.5">Free</span></span>
          </div>

          <h1 className="display-hero text-[clamp(48px,10vw,120px)] mb-6">
            This artifact<br />has expired.
          </h1>

          <p className="text-graphite-strong text-[17px] leading-relaxed mb-10 max-w-xl">
            Free-tier artifacts expire after 24 hours. Upgrade to Pro to keep artifacts
            live indefinitely and unlock higher rate limits.
          </p>

          <div className="flex flex-wrap items-center gap-5 mb-16">
            <Link
              href="/#pricing"
              className="inline-flex items-center gap-2.5 bg-signal text-signal-ink px-5 py-3 text-sm font-semibold hover:bg-signal/90 transition-colors"
            >
              Upgrade to Pro <span aria-hidden="true">→</span>
            </Link>
            <Link
              href="/"
              className="text-sm font-semibold text-ink border-b border-ink hover:text-signal hover:border-signal transition-colors pb-0.5"
            >
              Back to home
            </Link>
          </div>

          {/* Plan comparison — as a tabular row */}
          <div className="border-t border-rule">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="text-left py-3 pr-4 text-meta font-medium border-b border-rule"></th>
                  <th className="text-left py-3 px-4 text-meta font-medium border-b border-rule">Free</th>
                  <th className="text-left py-3 px-4 text-meta font-medium border-b border-rule">
                    <span className="text-signal">Pro · $9/mo</span>
                  </th>
                </tr>
              </thead>
              <tbody className="text-[14px] tabular-nums">
                <tr className="border-b border-rule">
                  <td className="py-4 pr-4 text-graphite">Active artifacts</td>
                  <td className="py-4 px-4">3</td>
                  <td className="py-4 px-4 text-ink">Unlimited</td>
                </tr>
                <tr className="border-b border-rule">
                  <td className="py-4 pr-4 text-graphite">Expiry</td>
                  <td className="py-4 px-4">24 hours</td>
                  <td className="py-4 px-4 text-ink">None</td>
                </tr>
                <tr className="border-b border-rule">
                  <td className="py-4 pr-4 text-graphite">Rate limit</td>
                  <td className="py-4 px-4">60 req/min</td>
                  <td className="py-4 px-4 text-ink">120 req/min</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </main>
  );
}
