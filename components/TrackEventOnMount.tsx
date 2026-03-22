"use client";

import { useEffect } from "react";
import { captureAnalyticsEvent } from "@/lib/analytics/client";

export function TrackEventOnMount({
  event,
  properties,
}: {
  event: string;
  properties?: Record<string, unknown>;
}) {
  useEffect(() => {
    captureAnalyticsEvent(event, properties);
  }, [event, properties]);

  return null;
}
