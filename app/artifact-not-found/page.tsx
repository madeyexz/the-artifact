import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";

export const metadata = {
  title: "Artifact Not Found",
  robots: { index: false, follow: false },
};

export default function ArtifactNotFoundPage() {
  return (
    <main className="flex flex-col min-h-screen">
      <PageHeader />

      <section className="flex-1 flex items-center justify-center px-6 py-24">
        <div className="max-w-lg w-full">
          <div className="flex items-center gap-3 text-meta mb-8">
            <span aria-hidden="true" className="inline-block h-1.5 w-1.5 bg-graphite" />
            <span>404 · Artifact not found</span>
          </div>

          <h1 className="display-hero text-[clamp(48px,9vw,96px)] mb-6">
            Gone or<br />never was.
          </h1>

          <p className="text-graphite-strong text-[17px] leading-relaxed mb-10 max-w-md">
            This artifact doesn&apos;t exist, or it may have been deleted, expired, or
            taken down. Check the URL, or head back to the home page.
          </p>

          <div className="flex flex-wrap items-center gap-5">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 bg-signal text-signal-ink px-5 py-3 text-sm font-semibold hover:bg-signal/90 transition-colors"
            >
              Go home <span aria-hidden="true">→</span>
            </Link>
            <Link
              href="/docs"
              className="text-sm font-semibold text-ink border-b border-ink hover:text-signal hover:border-signal transition-colors pb-0.5"
            >
              Read the docs
            </Link>
          </div>

          <div className="mt-16 flex flex-wrap gap-x-8 gap-y-3 text-meta border-t border-rule pt-6">
            <span>Status <span className="text-ink ml-1.5">404</span></span>
            <span>Reason <span className="text-ink ml-1.5">not-found</span></span>
            <span>Retry <span className="text-ink ml-1.5">not helpful</span></span>
          </div>
        </div>
      </section>
    </main>
  );
}
