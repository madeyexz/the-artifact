"use client";

import posthog from "posthog-js";

const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const POSTHOG_HOST =
  process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com";

let isInitialized = false;

function analyticsEnabled() {
  return typeof window !== "undefined" && typeof POSTHOG_KEY === "string";
}

export function initAnalytics() {
  if (!analyticsEnabled() || isInitialized) {
    return;
  }

  posthog.init(POSTHOG_KEY!, {
    api_host: POSTHOG_HOST,
    autocapture: false,
    capture_pageleave: false,
    capture_pageview: false,
    disable_session_recording: true,
    person_profiles: "identified_only",
  });

  posthog.register({
    app_name: "mysite-artifact",
    app_kind: "ai_native_service",
  });

  isInitialized = true;
}

export function captureAnalyticsEvent(
  event: string,
  properties?: Record<string, unknown>,
) {
  if (!analyticsEnabled()) {
    return;
  }

  initAnalytics();
  posthog.capture(event, properties);
}

export function identifyAnalyticsUser(
  distinctId: string,
  properties?: Record<string, unknown>,
) {
  if (!analyticsEnabled()) {
    return;
  }

  initAnalytics();

  const currentDistinctId = posthog.get_distinct_id();
  const aliasKey = `analytics:alias:${distinctId}`;

  if (
    currentDistinctId &&
    currentDistinctId !== distinctId &&
    !window.sessionStorage.getItem(aliasKey)
  ) {
    posthog.alias(distinctId, currentDistinctId);
    window.sessionStorage.setItem(aliasKey, "1");
  }

  posthog.identify(distinctId, properties);
}

export function resetAnalyticsIdentity() {
  if (!analyticsEnabled() || !isInitialized) {
    return;
  }

  posthog.reset();
}
