import { AuthenticatedProviders } from "@/components/AuthenticatedProviders";

export default function OauthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AuthenticatedProviders>{children}</AuthenticatedProviders>;
}
