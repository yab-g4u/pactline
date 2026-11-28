import { McpSettingsPanel } from "@/components/mcp-settings-panel";
import { createDemoSessionUser, getServerSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function McpIntegrationPage() {
  const user = (await getServerSessionUser()) ?? createDemoSessionUser();

  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="kicker">Developers · MCP Integration</span>
          <h1>Model Context Protocol Server</h1>
          <p className="pa-page-sub">
            Connect Claude and compatible AI agents to Pactline for tool discovery, provider search,
            and managed inference execution.
          </p>
        </div>
      </div>
      <McpSettingsPanel user={user} />
    </div>
  );
}
