"use client";

import { type ReactNode, useState } from "react";
import { captureAnalyticsEvent } from "@/lib/analytics/client";

export function TrackedCodeBlock({
  children,
  copyText,
  eventProperties,
  label,
}: {
  children: ReactNode;
  copyText: string;
  eventProperties?: Record<string, unknown>;
  label?: string;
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
    <div className="border border-rule bg-surface">
      {label && (
        <div className="flex items-center justify-between border-b border-rule px-4 py-2.5">
          <span className="text-meta">{label}</span>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="text-meta hover:text-ink transition-colors"
          >
            {copied ? "copied" : "copy"}
          </button>
        </div>
      )}
      <div className="relative">
        {!label && (
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="absolute right-3 top-3 text-meta hover:text-ink transition-colors"
          >
            {copied ? "copied" : "copy"}
          </button>
        )}
        <pre className="px-5 py-4 overflow-x-auto font-mono text-[12.5px] leading-[1.75] text-ink">
          <code>{children}</code>
        </pre>
      </div>
    </div>
  );
}
