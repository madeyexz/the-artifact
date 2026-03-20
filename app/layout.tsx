import type { Metadata } from "next";
import Link from "next/link";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "mysite-artifact",
  description: "One-request static hosting for agents",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col">
        <ConvexClientProvider>
          <div className="flex-1">{children}</div>
          <footer className="border-t border-gray-200 py-4 px-6 text-center text-sm text-gray-500">
            <span>© {new Date().getFullYear()} mysite-artifact</span>
            {" · "}
            <Link href="/policy" className="hover:underline text-gray-600">
              Acceptable Use Policy
            </Link>
          </footer>
        </ConvexClientProvider>
      </body>
    </html>
  );
}
