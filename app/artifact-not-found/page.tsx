import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";

export const metadata = {
  title: "Artifact Not Found",
  robots: { index: false, follow: false },
};

export default function ArtifactNotFoundPage() {
  return (
    <main className="flex flex-col min-h-screen bg-site-bg text-site-text">
      <PageHeader />

      <section className="flex-1 flex items-center justify-center px-6 py-20 relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-site-blue/[0.03] rounded-full blur-3xl" />
        </div>

        <div className="relative z-10 max-w-md w-full text-center">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 rounded-full border border-site-border bg-site-bg-elevated/50 backdrop-blur-sm px-4 py-1.5 text-xs font-sans text-site-text-dim mb-8">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-site-text-dim shadow-[0_0_6px_rgba(113,113,122,0.6)]" />
            404
          </div>

          <h1
            className="text-3xl md:text-5xl font-bold tracking-tight mb-4 font-sans leading-[1.15]"
            style={{
              background: "linear-gradient(180deg, #ffffff, #a1a1aa)",
              backgroundClip: "text",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
            }}
          >
            Artifact not found
          </h1>

          <p className="text-base md:text-lg text-site-text-muted leading-relaxed mb-10">
            This artifact doesn&apos;t exist, or it may have been removed.
          </p>

          <Link
            href="/"
            className="inline-block rounded-lg bg-site-blue text-white px-8 py-3.5 text-sm font-sans font-medium transition-all duration-200 hover:bg-site-blue-bright hover:shadow-[0_0_40px_rgba(59,130,246,0.35)]"
          >
            Go to my-site.io
          </Link>
        </div>
      </section>
    </main>
  );
}
