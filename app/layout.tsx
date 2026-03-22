import type { Metadata } from "next";
import { ConvexAuthNextjsServerProvider } from "@convex-dev/auth/nextjs/server";
import { Inter } from "next/font/google";
import { AnalyticsProvider } from "@/components/AnalyticsProvider";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import { SiteFooter } from "@/components/SiteFooter";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});


export const metadata: Metadata = {
  title: "my-site.io — Instant Artifact Hosting",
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
            <AnalyticsProvider>
              <div className="flex-1">{children}</div>
              <SiteFooter />
            </AnalyticsProvider>
          </ConvexClientProvider>
        </ConvexAuthNextjsServerProvider>
      </body>
    </html>
  );
}
