import { SettingsClient } from "@/components/settings-client";
import { createDemoSessionUser, getServerSessionUser } from "@/lib/auth";
import { PROVIDERS } from "@/lib/catalog";
import { isProviderConfigured } from "@/lib/provider-probe";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const sessionUser = await getServerSessionUser();
  const user = sessionUser ?? createDemoSessionUser();

  const providerKeyStates = PROVIDERS.map((p) => ({
    providerId: p.id,
    name: p.name,
    envKey: p.envKey,
    configured: isProviderConfigured(p),
  }));

  return (
    <SettingsClient
      activeTab="account"
      user={user}
      providerKeyStates={providerKeyStates}
      isAuthenticated={Boolean(sessionUser)}
    />
  );
}
