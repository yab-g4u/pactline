import { PaymentsPanel } from "@/components/payments-panel";
import { getProviderViews } from "@/lib/provider-view";

export const dynamic = "force-dynamic";

export default async function PaymentsPage() {
  const { providers } = await getProviderViews();
  return <PaymentsPanel providers={providers} />;
}
