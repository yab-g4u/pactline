import { AppLaunchpad } from "@/components/app-launchpad";
import { PROVIDERS } from "@/lib/catalog";
import { isProviderConfigured } from "@/lib/provider-probe";
import { listExecutions, listWorkflows } from "@/lib/workflow/store";

export const dynamic = "force-dynamic";

export default function AppLaunchpadPage() {
  const workflows = listWorkflows();
  const executions = listExecutions();
  const configuredCount = PROVIDERS.filter((p) => isProviderConfigured(p)).length;

  return (
    <AppLaunchpad
      workflowCount={workflows.length}
      executionCount={executions.length}
      configuredCount={configuredCount}
      providerCount={PROVIDERS.length}
    />
  );
}
