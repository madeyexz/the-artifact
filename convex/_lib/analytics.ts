export type AnalyticsMetadata = Record<string, unknown>;

type ClientContextInput = {
  clientName?: string | null;
  clientVersion?: string | null;
  runId?: string | null;
  userAgent?: string | null;
};

function compactValue(
  value: unknown,
): value is string | number | boolean | Record<string, unknown> | unknown[] | null {
  return value !== undefined;
}

function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function buildUserActorId(userId: string) {
  return `user:${userId}`;
}

export function buildApiKeyActorId(apiKeyHash: string) {
  return `api_key:${apiKeyHash}`;
}

export function bucketArtifactSize(bytes?: number | null) {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes <= 0) {
    return undefined;
  }

  if (bytes < 10 * 1024) return "tiny";
  if (bytes < 100 * 1024) return "small";
  if (bytes < 500 * 1024) return "medium";
  if (bytes < 1024 * 1024) return "large";
  return "xlarge";
}

export function inferUserAgentFamily(userAgent?: string | null) {
  if (!userAgent) {
    return undefined;
  }

  const normalized = userAgent.toLowerCase();

  if (normalized.includes("openai")) return "openai";
  if (normalized.includes("claude")) return "claude";
  if (normalized.includes("curl")) return "curl";
  if (normalized.includes("python")) return "python";
  if (normalized.includes("node")) return "node";
  if (normalized.includes("go-http-client")) return "go";
  if (normalized.includes("mozilla")) return "browser";

  return "unknown";
}

export function mergeAnalyticsMetadata(
  ...records: Array<Record<string, unknown> | undefined>
): AnalyticsMetadata | undefined {
  const entries = records.flatMap((record) =>
    Object.entries(record ?? {}).filter(([, value]) => compactValue(value)),
  );

  if (entries.length === 0) {
    return undefined;
  }

  return Object.fromEntries(entries);
}

export function buildClientContext(
  input: ClientContextInput,
) {
  return mergeAnalyticsMetadata({
    client_name: input.clientName ?? undefined,
    client_version: input.clientVersion ?? undefined,
    run_id: input.runId ?? undefined,
    user_agent_family: inferUserAgentFamily(input.userAgent ?? undefined),
  });
}

export function flattenAnalyticsMetadata(
  metadata: unknown,
) {
  if (!isPlainObject(metadata)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(metadata).filter(([, value]) => compactValue(value)),
  );
}
