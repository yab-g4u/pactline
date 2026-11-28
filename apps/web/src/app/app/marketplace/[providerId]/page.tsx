import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function LegacyProviderDetailRedirectPage({
  params,
}: {
  params: Promise<{ providerId: string }>;
}) {
  const { providerId } = await params;
  redirect(`/app/marketplace/providers/${encodeURIComponent(providerId)}`);
}
