const DEFAULT_FRONTEND_URL = "https://artifact.ianhsiao.me";

export function getConfiguredFrontendUrl(fallback = DEFAULT_FRONTEND_URL) {
  const rawUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.SITE_URL || fallback;
  return rawUrl.replace(/\/+$/, "");
}

export function getUpgradeUrl() {
  return `${getConfiguredFrontendUrl()}/dashboard`;
}

export function quotaExceededMessage(resource: string) {
  return `Free tier limit reached. Upgrade to Pro for more ${resource} at ${getUpgradeUrl()}`;
}
