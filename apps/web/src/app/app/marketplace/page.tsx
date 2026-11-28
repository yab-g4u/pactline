import { MarketplaceClient } from "@/components/marketplace-client";
import { getMarketplaceSnapshot } from "@/lib/marketplace/ingest";

export const dynamic = "force-dynamic";

export default async function MarketplacePage() {
  const snapshot = await getMarketplaceSnapshot();
  return <MarketplaceClient initialSnapshot={snapshot} />;
}
