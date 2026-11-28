import { AnalyticsClient } from "@/components/analytics-client";
import { createDemoSessionUser, getServerSessionUser } from "@/lib/auth";
import { listUsageForUser } from "@/lib/mcp/store";
import { getProviderSnapshots } from "@/lib/provider-probe";
import { listExecutions } from "@/lib/workflow/store";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const user = (await getServerSessionUser()) ?? createDemoSessionUser();
  const [{ snapshots, checkedAt }, executions, usage] = await Promise.all([
    getProviderSnapshots(false),
    Promise.resolve(listExecutions()),
    Promise.resolve(listUsageForUser(user.id, { limit: 100 })),
  ]);

  return (
    <AnalyticsClient
      usageRecords={usage.records}
      executions={executions}
      snapshots={snapshots}
      checkedAt={checkedAt}
    />
  );
}
