import { MarketplaceExplorer } from "@/components/marketplace-explorer";
import { getProviderViews } from "@/lib/provider-view";

export const dynamic = "force-dynamic";

export default async function MarketplacePage() {
  const { checkedAt, providers } = await getProviderViews();
  return <MarketplaceExplorer providers={providers} checkedAt={checkedAt} />;
}
