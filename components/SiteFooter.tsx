import Link from "next/link";
import { SITE_LABEL } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="border-t border-rule mt-auto">
      <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-5 px-5 py-8 text-sm text-graphite sm:flex-row sm:items-center sm:px-6">
        <div>
          <span className="text-ink">{SITE_LABEL}</span>
          <span className="ml-2">Hosting API v1</span>
          <span className="ml-2">{new Date().getFullYear()}</span>
        </div>

        <div className="flex items-center gap-5">
          <Link href="/docs" className="hover:text-ink transition-colors">
            Docs
          </Link>
          <Link href="/policy" className="hover:text-ink transition-colors">
            Policy
          </Link>
          <a
            href="mailto:ian.xiao0918@gmail.com"
            className="hover:text-ink transition-colors"
          >
            Contact
          </a>
        </div>
      </div>
    </footer>
  );
}
