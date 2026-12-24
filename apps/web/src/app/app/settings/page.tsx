import { SettingsScreenClient } from "@/components/bidbox/settings-screen";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  return (
    <SettingsScreenClient
      backendConfigured={Boolean(process.env.BIDBOX_API_URL?.trim())}
      geminiConfigured={Boolean(process.env.GEMINI_API_KEY?.trim())}
      groqConfigured={Boolean(process.env.GROQ_API_KEY?.trim())}
      searxngConfigured={Boolean(process.env.SEARXNG_URL?.trim())}
    />
  );
}
