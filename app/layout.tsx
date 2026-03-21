import type { Metadata } from "next";
import { ConvexAuthNextjsServerProvider } from "@convex-dev/auth/nextjs/server";
import { Inter } from "next/font/google";
import Link from "next/link";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});


export const metadata: Metadata = {
  title: "my-site.io",
  description: "One-request static hosting for agents",
  icons: {
    icon: "/favicon-4-deploy.svg",
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${inter.variable} antialiased`}
    >
      <body className="min-h-screen flex flex-col font-sans bg-site-bg text-site-text">
        <ConvexAuthNextjsServerProvider>
          <ConvexClientProvider>
            <div className="flex-1">{children}</div>
            <footer className="border-t border-site-border py-6 px-6">
              <div className="max-w-6xl mx-auto flex items-center justify-between">
                <p className="text-xs font-mono text-site-text-dim">
                  <span className="text-site-blue">my-site.io</span>
                  <span className="mx-2">/</span>
                  {new Date().getFullYear()}
                </p>
                <div className="flex items-center gap-4 text-xs font-mono text-site-text-dim">
                  <Link
                    href="/policy"
                    className="hover:text-site-text transition-colors"
                  >
                    acceptable use
                  </Link>
                  <span className="text-site-border">|</span>
                  <span>built with next.js + convex</span>
                </div>
              </div>
            </footer>
          </ConvexClientProvider>
        </ConvexAuthNextjsServerProvider>
      </body>
    </html>
  );
}
