"use client";

import { ConvexAuthNextjsProvider } from "@convex-dev/auth/nextjs";
import { ConvexReactClient } from "convex/react";
import { ReactNode, useMemo } from "react";

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;

  const client = useMemo(() => {
    if (!convexUrl) return null;
    return new ConvexReactClient(convexUrl);
  }, [convexUrl]);

  if (!client) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center p-8">
          <h1 className="text-xl font-bold text-gray-900 mb-2">
            Convex not configured
          </h1>
          <p className="text-gray-600">
            Set <code className="bg-gray-100 px-1 rounded">NEXT_PUBLIC_CONVEX_URL</code> in{" "}
            <code className="bg-gray-100 px-1 rounded">.env.local</code> to connect to your Convex backend.
          </p>
          <p className="text-gray-500 text-sm mt-2">
            Run <code className="bg-gray-100 px-1 rounded">bunx convex dev</code> to get your deployment URL.
          </p>
        </div>
      </div>
    );
  }

  return <ConvexAuthNextjsProvider client={client}>{children}</ConvexAuthNextjsProvider>;
}
