import { AnalyticsClient } from "@/components/analytics-client";
import { createDemoSessionUser, getServerSessionUser } from "@/lib/auth";
import { listUsageForUser } from "@/lib/mcp/store";
import { getProviderSnapshots } from "@/lib/provider-probe";
import { listExecutions } from "@/lib/workflow/store";

export const dynamic = "force-dynamic";

export default async function IntelligencePage() {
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
      kicker="Platform · Intelligence & SLA"
      title="Measured Performance & Analytics"
      subtitle="Live probe latencies, request throughput, token spend, and session SLA guarantee evaluations computed exclusively from real recorded executions."
    />
  );
}
