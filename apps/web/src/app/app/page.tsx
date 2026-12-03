import { AppLaunchpad } from "@/components/app-launchpad";

export const dynamic = "force-dynamic";

export default function AppOverviewPage() {
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const backendConfigured = Boolean(process.env.BIDBOX_API_URL?.trim());

  return (
    <AppLaunchpad
      geminiConfigured={geminiConfigured}
      backendConfigured={backendConfigured}
    />
  );
}
