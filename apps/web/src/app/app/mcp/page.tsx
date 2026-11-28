import { McpSettingsPanel } from "@/components/mcp-settings-panel";
import { createDemoSessionUser, getServerSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function McpIntegrationPage() {
  const user = (await getServerSessionUser()) ?? createDemoSessionUser();
  return <McpSettingsPanel user={user} />;
}
