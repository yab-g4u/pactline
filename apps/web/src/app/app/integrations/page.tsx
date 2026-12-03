import { IntegrationsClient } from "@/components/bidbox/integrations-screen";

export const dynamic = "force-dynamic";

export default function AppIntegrationsPage() {
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const backendConfigured = Boolean(process.env.BIDBOX_API_URL?.trim());
  return (
    <IntegrationsClient
      geminiConfigured={geminiConfigured}
      backendConfigured={backendConfigured}
    />
  );
}
