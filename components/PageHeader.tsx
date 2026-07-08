"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SITE_LABEL } from "@/lib/site";

export function PageHeader({ children }: { children?: React.ReactNode }) {
  const pathname = usePathname();
  const isAuthenticated = pathname === "/dashboard";

  const navLinks = [
    { href: "/", label: "home" },
    { href: "/docs", label: "docs" },
    { href: "/dashboard", label: "dashboard" },
    ...(!isAuthenticated ? [{ href: "/dashboard#api-key", label: "api key" }] : []),
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-rule bg-paper/85 backdrop-blur-md backdrop-saturate-150">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-5 sm:px-6">
        <Link href="/" className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-3 bg-signal"
          >
          </span>
          <span className="text-sm font-semibold text-ink">
            {SITE_LABEL}
          </span>
        </Link>
        <div className="flex items-center gap-5">
          <nav className="hidden items-center gap-5 text-sm text-graphite md:flex">
            {navLinks.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={
                  pathname === href
                    ? "text-ink"
                    : "hover:text-ink transition-colors"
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
