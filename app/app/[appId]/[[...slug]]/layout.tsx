"use client";

import { NextAppProvider } from "@json-render/next";
import { registry } from "@/lib/jsonRender/registry";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <NextAppProvider registry={registry} handlers={{}}>
      {children}
    </NextAppProvider>
  );
}
