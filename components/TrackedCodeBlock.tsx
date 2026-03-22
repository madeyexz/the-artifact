"use client";

import { type ReactNode, useState } from "react";
import { captureAnalyticsEvent } from "@/lib/analytics/client";

export function TrackedCodeBlock({
  children,
  copyText,
  eventProperties,
}: {
  children: ReactNode;
  copyText: string;
  eventProperties?: Record<string, unknown>;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(copyText);
      setCopied(true);
      captureAnalyticsEvent("docs_example_copied", {
        source_surface: "docs",
        ...eventProperties,
      });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures.
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          void handleCopy();
        }}
        className="absolute right-3 top-3 rounded border border-site-border bg-site-bg-card px-2 py-1 text-xs text-site-text-muted transition-colors hover:bg-site-border hover:text-site-text"
      >
        {copied ? "Copied!" : "Copy"}
      </button>
      <pre className="bg-site-bg-elevated border border-site-border rounded-lg p-4 overflow-x-auto text-sm leading-relaxed text-site-text">
        <code>{children}</code>
      </pre>
    </div>
  );
}
