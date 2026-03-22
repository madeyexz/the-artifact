import Image from "next/image";
import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-site-border py-8 px-6">
      <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs text-site-text-dim">
          <Image src="/favicon-4-deploy.svg" alt="my-site.io" width={18} height={18} />
          <span className="text-site-blue">my-site.io</span>
          <span className="mx-1">/</span>
          {new Date().getFullYear()}
        </div>

        <div className="flex items-center gap-5 text-xs text-site-text-dim">
          <Link href="/docs" className="hover:text-site-text transition-colors">
            docs
          </Link>
          <Link href="/policy" className="hover:text-site-text transition-colors">
            policy
          </Link>
          <a
            href="mailto:ian.xiao0918@gmail.com"
            className="inline-flex items-center gap-1.5 rounded-md border border-site-border px-3 py-1.5 hover:border-site-blue hover:text-site-blue transition-colors"
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor">
              <path d="M3 4a2 2 0 00-2 2v1.161l8.441 4.221a1.25 1.25 0 001.118 0L19 7.162V6a2 2 0 00-2-2H3z" />
              <path d="M19 8.839l-7.556 3.778a2.75 2.75 0 01-2.888 0L1 8.839V14a2 2 0 002 2h14a2 2 0 002-2V8.839z" />
            </svg>
            contact developer
          </a>
        </div>
      </div>
    </footer>
  );
}
