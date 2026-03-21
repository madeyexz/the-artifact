import VerifyPageClient from "./verify-page-client";

type VerifySearchParams = Record<string, string | string[] | undefined>;

type VerifyPageProps = {
  searchParams?: Promise<VerifySearchParams>;
};

function getSingleValue(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value ?? null;
}

export default async function VerifyPage({ searchParams }: VerifyPageProps) {
  const resolvedSearchParams = (await searchParams) ?? {};

  return (
    <VerifyPageClient
      token={getSingleValue(resolvedSearchParams.token)}
      email={getSingleValue(resolvedSearchParams.email)}
    />
  );
}
