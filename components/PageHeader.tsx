"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function PageHeader({ children }: { children?: React.ReactNode }) {
  const pathname = usePathname();
  const isAuthenticated = pathname === "/dashboard";

  const navLinks = [
    { href: "/", label: "home" },
    { href: "/docs", label: "docs" },
    { href: "/dashboard", label: "dashboard" },
    ...(!isAuthenticated ? [{ href: "/auth", label: "sign in" }] : []),
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-rule bg-paper/85 backdrop-blur-md backdrop-saturate-150">
      <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="relative inline-block h-4 w-4 bg-signal"
          >
            <span className="absolute inset-[3px] bg-paper" />
          </span>
          <span className="font-display text-sm font-extrabold tracking-tight text-ink uppercase">
            my-site.io
          </span>
          <span className="hidden sm:inline text-meta ml-1 px-1.5 py-0.5 border border-rule">
            beta
          </span>
        </Link>
        <div className="flex items-center gap-6">
          <nav className="hidden md:flex items-center gap-6 text-meta">
            {navLinks.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={
                  pathname === href
                    ? "text-ink"
                    : "text-graphite hover:text-ink transition-colors"
                }
              >
                {label}
              </Link>
            ))}
          </nav>
          {children}
        </div>
      </div>
    </header>
  );
}
