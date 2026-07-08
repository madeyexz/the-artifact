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

export const SITE_LABEL =
  process.env.NEXT_PUBLIC_SITE_LABEL ?? getHostname(APP_ORIGIN);
