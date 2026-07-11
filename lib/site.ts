const vercelAppOrigin = process.env.VERCEL_URL
  ? `https://${process.env.VERCEL_URL}`
  : undefined;
const configuredAppOrigin =
  process.env.NEXT_PUBLIC_APP_URL?.trim() || vercelAppOrigin;

if (process.env.NODE_ENV === "production" && !configuredAppOrigin) {
  throw new Error("NEXT_PUBLIC_APP_URL is required for production builds");
}

export const APP_ORIGIN = (configuredAppOrigin || "http://localhost:3001").replace(
  /\/$/,
  "",
);

function getHostname(origin: string) {
  try {
    return new URL(origin).hostname;
  } catch {
    return "localhost";
  }
}

export const SITE_HOSTNAME = getHostname(APP_ORIGIN);
export const SITE_LABEL =
  process.env.NEXT_PUBLIC_SITE_LABEL ?? "The Artifact";
