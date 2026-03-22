"use client";

import { type ReactNode, useEffect } from "react";
import { initAnalytics } from "@/lib/analytics/client";

export function AnalyticsProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    initAnalytics();
  }, []);

  return <>{children}</>;
}
