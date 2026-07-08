export const APP_ORIGIN = (
  process.env.NEXT_PUBLIC_APP_URL ?? "https://artifact.ianhsiao.me"
).replace(/\/$/, "");

function getHostname(origin: string) {
  try {
    return new URL(origin).hostname;
  } catch {
    return "artifact.ianhsiao.me";
  }
}

export const SITE_HOSTNAME = getHostname(APP_ORIGIN);
export const SITE_LABEL =
  process.env.NEXT_PUBLIC_SITE_LABEL ?? "The Artifact";
