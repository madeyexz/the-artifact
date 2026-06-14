import { fetchQuery } from "convex/nextjs";
import { createNextApp } from "@json-render/next/server";
import { cache } from "react";
import { api } from "@/convex/_generated/api";
import { resolveAppRouteSegments } from "@/lib/jsonRender/appRoute";
import { safeNormalizeAppTheme } from "@/lib/jsonRender/theme";
import { unstable_cache } from "next/cache";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppPageClient } from "./client";

type PageProps = {
  params: Promise<{ appId: string; slug?: string[] }>;
};

export const revalidate = 60;

const getCachedApp = unstable_cache(
  async (appId: string) => fetchQuery(api.apps.getAppSpec, { appId }),
  ["hosted-app-spec"],
  { revalidate: 60 },
);

const getApp = cache(getCachedApp);

export default async function AppPage({ params }: PageProps) {
  const { appId, slug } = await params;

  const app = await getApp(appId);
  if (!app) notFound();

  const routeSegments = resolveAppRouteSegments(app.title, slug ?? []);
  const theme = safeNormalizeAppTheme(
    typeof app.spec === "object" && app.spec !== null
      ? (app.spec as { theme?: unknown }).theme
      : undefined,
  );

  const { getPageData } = createNextApp({ spec: app.spec });
  const pageData = await getPageData({
    params: Promise.resolve({ slug: routeSegments }),
  });

  if (!pageData) notFound();

  return (
    <AppPageClient
      spec={pageData.spec}
      basePath={`/app/${appId}`}
      initialState={pageData.initialState}
      layoutSpec={pageData.layoutSpec}
      routeKey={routeSegments[0] ?? "home"}
      theme={theme}
    />
  );
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { appId, slug } = await params;

  const app = await getApp(appId);
  if (!app) return {};

  const routeSegments = resolveAppRouteSegments(app.title, slug ?? []);

  const { generateMetadata: genMeta } = createNextApp({ spec: app.spec });
  return genMeta({ params: Promise.resolve({ slug: routeSegments }) });
}
