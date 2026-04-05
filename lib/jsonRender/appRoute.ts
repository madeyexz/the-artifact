import { slugifyTitle } from "@/convex/_lib/urlUtils";

export function resolveAppRouteSegments(
  title: string | undefined,
  slug: string[],
): string[] {
  if (!title || slug.length === 0) {
    return slug;
  }

  const titleSlug = slugifyTitle(title);
  if (titleSlug && slug[0] === titleSlug) {
    return slug.slice(1);
  }

  return slug;
}
