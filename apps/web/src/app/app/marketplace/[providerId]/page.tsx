import { notFound } from "next/navigation";
import { ProviderProfile } from "@/components/provider-profile";
import { getProviderView } from "@/lib/provider-view";

export const dynamic = "force-dynamic";

export default async function ProviderDetailPage({
  params,
}: {
  params: Promise<{ providerId: string }>;
}) {
  const { providerId } = await params;
  const provider = await getProviderView(providerId);
  if (!provider) {
    notFound();
  }
  return <ProviderProfile provider={provider} checkedAt={new Date().toISOString()} />;
}
