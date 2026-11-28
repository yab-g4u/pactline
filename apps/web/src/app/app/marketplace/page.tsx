import { MarketplaceClient } from "@/components/marketplace-client";
import { getProviderSnapshots } from "@/lib/provider-probe";

export const dynamic = "force-dynamic";

export default async function MarketplacePage() {
  const { checkedAt, snapshots } = await getProviderSnapshots(false);
  return <MarketplaceClient initialSnapshots={snapshots} initialCheckedAt={checkedAt} />;
}
