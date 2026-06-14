import { AuthenticatedProviders } from "@/components/AuthenticatedProviders";

export default function ClaimLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AuthenticatedProviders>{children}</AuthenticatedProviders>;
}
