"use client";

import { PageRenderer } from "@json-render/next";
import type { Spec } from "@json-render/core";

interface AppPageClientProps {
  spec: Spec;
  initialState?: Record<string, unknown>;
  layoutSpec?: Spec | null;
}

export function AppPageClient({ spec, initialState, layoutSpec }: AppPageClientProps) {
  return (
    <PageRenderer
      spec={spec}
      initialState={initialState}
      layoutSpec={layoutSpec ?? undefined}
    />
  );
}
