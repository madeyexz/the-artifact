import { fetchQuery } from "convex/nextjs";
import { createNextApp } from "@json-render/next/server";
import { api } from "@/convex/_generated/api";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppPageClient } from "./client";

type PageProps = {
  params: Promise<{ appId: string; slug?: string[] }>;
};

async function getApp(appId: string) {
  return await fetchQuery(api.apps.getAppSpec, { appId });
}

export default async function AppPage({ params }: PageProps) {
  const { appId, slug } = await params;

  const app = await getApp(appId);
  if (!app) notFound();

  const { getPageData } = createNextApp({ spec: app.spec });
  const pageData = await getPageData({
    params: Promise.resolve({ slug: slug ?? [] }),
  });

  if (!pageData) notFound();

  return (
    <AppPageClient
      spec={pageData.spec}
      basePath={`/app/${appId}`}
      initialState={pageData.initialState}
      layoutSpec={pageData.layoutSpec}
    />
  );
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { appId, slug } = await params;

  const app = await getApp(appId);
  if (!app) return {};

  const { generateMetadata: genMeta } = createNextApp({ spec: app.spec });
  return genMeta({ params: Promise.resolve({ slug: slug ?? [] }) });
}
