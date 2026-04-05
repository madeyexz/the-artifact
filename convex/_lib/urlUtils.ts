/** Convert a title string into a URL-safe slug. */
export function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Build public artifact URL, appending a slug when title is available. */
export function artifactUrl(
  siteUrl: string,
  artifactId: string,
  title?: string,
): string {
  const slug = title ? slugifyTitle(title) : "";
  return slug
    ? `${siteUrl}/a/${artifactId}/${slug}`
    : `${siteUrl}/a/${artifactId}`;
}

/** Build a stable public image URL. */
export function imageUrl(siteUrl: string, imageId: string): string {
  return `${siteUrl}/i/${imageId}`;
}

/** Build a stable public dataset URL. */
export function datasetUrl(
  siteUrl: string,
  workspaceId: string,
  name: string,
): string {
  return `${siteUrl}/d/${encodeURIComponent(workspaceId)}/${encodeURIComponent(name)}.json`;
}

/** Build a stable public CSV file URL. */
export function csvFileUrl(siteUrl: string, csvFileId: string): string {
  return `${siteUrl}/c/${encodeURIComponent(csvFileId)}`;
}
