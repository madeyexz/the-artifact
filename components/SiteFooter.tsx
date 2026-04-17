import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-rule mt-auto">
      <div className="max-w-6xl mx-auto px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="relative inline-block h-3.5 w-3.5 bg-signal"
          >
            <span className="absolute inset-[2.5px] bg-paper" />
          </span>
          <span className="text-meta">
            my-site.io
            <span className="text-ink ml-2">· Hosting API v1</span>
            <span className="ml-2">· © {new Date().getFullYear()}</span>
          </span>
        </div>

        <div className="flex items-center gap-6 text-meta">
          <Link href="/docs" className="hover:text-ink transition-colors">
            Docs
          </Link>
          <Link href="/policy" className="hover:text-ink transition-colors">
            Policy
          </Link>
          <a
            href="mailto:ian.xiao0918@gmail.com"
            className="inline-flex items-center gap-2 border border-rule px-3 py-1.5 hover:border-ink hover:text-ink transition-colors"
          >
            Contact →
          </a>
        </div>
      </div>
    </footer>
  );
}
