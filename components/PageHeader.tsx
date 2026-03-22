"use client";

import Image from "next/image";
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
    <header className="sticky top-0 z-50 border-b border-site-border bg-site-bg/80 backdrop-blur-md">
      <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Link href="/" className="flex items-center gap-2">
            <Image src="/favicon-4-deploy.svg" alt="my-site.io" width={24} height={24} />
            <span className="font-sans font-bold text-sm text-site-text">
              my-site.io
            </span>
          </Link>
          <span className="text-[10px] font-sans text-site-text-dim ml-1 px-1.5 py-0.5 border border-site-border rounded">
            beta
          </span>
        </div>
        <div className="flex items-center gap-6">
          <nav className="hidden md:flex items-center gap-6 text-xs font-sans text-site-text-muted">
            {navLinks.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={
                  pathname === href
                    ? "text-site-text"
                    : "hover:text-site-text transition-colors"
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
