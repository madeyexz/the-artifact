"use client";

import { useMemo } from "react";
import { PageRenderer } from "@json-render/next";
import type { Spec } from "@json-render/core";

interface AppPageClientProps {
  spec: Spec;
  basePath: string;
  initialState?: Record<string, unknown>;
  layoutSpec?: Spec | null;
  routeKey: string;
}

/**
 * Rewrite internal Link hrefs to include the app's base path.
 * e.g. "/iphone" -> "/app/abc123/iphone"
 */
function rewriteLinks(spec: Spec, basePath: string): Spec {
  const elements = { ...spec.elements };
  for (const [id, el] of Object.entries(elements)) {
    if (el.type === "Link" && typeof el.props?.href === "string") {
      const href = el.props.href as string;
      if (href.startsWith("/") && !href.startsWith(basePath)) {
        elements[id] = {
          ...el,
          props: { ...el.props, href: `${basePath}${href === "/" ? "" : href}` },
        };
      }
    }
  }
  return { ...spec, elements };
}

export function AppPageClient({
  spec,
  basePath,
  initialState,
  layoutSpec,
  routeKey,
}: AppPageClientProps) {
  const rewrittenSpec = useMemo(() => rewriteLinks(spec, basePath), [spec, basePath]);
  const rewrittenLayout = useMemo(
    () => (layoutSpec ? rewriteLinks(layoutSpec, basePath) : undefined),
    [layoutSpec, basePath],
  );

  return (
    <div className="hosted-app-page" data-route={routeKey}>
      <PageRenderer
        spec={rewrittenSpec}
        initialState={initialState}
        layoutSpec={rewrittenLayout}
      />
    </div>
  );
}
