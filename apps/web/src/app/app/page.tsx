import { OverviewDashboard } from "@/components/overview-dashboard";
import { getProviderViews } from "@/lib/provider-view";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const { checkedAt, providers } = await getProviderViews();
  return <OverviewDashboard providers={providers} checkedAt={checkedAt} />;
}
