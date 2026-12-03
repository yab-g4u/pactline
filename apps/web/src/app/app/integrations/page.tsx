import { IntegrationsClient } from "@/components/bidbox/integrations-screen";
import { resolveSafeSearxngUrl } from "@/lib/bidbox/search-guard";

export const dynamic = "force-dynamic";

export default function AppIntegrationsPage() {
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const groqConfigured = Boolean(process.env.GROQ_API_KEY?.trim());
  const searxngConfigured = Boolean(resolveSafeSearxngUrl(process.env.SEARXNG_URL));
  const backendConfigured = Boolean(process.env.BIDBOX_API_URL?.trim());
  return (
    <IntegrationsClient
      geminiConfigured={geminiConfigured}
      groqConfigured={groqConfigured}
      searxngConfigured={searxngConfigured}
      backendConfigured={backendConfigured}
    />
  );
}
