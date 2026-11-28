import { notFound } from "next/navigation";
import { SettingsClient, type SettingsTab } from "@/components/settings-client";
import { createDemoSessionUser, getServerSessionUser } from "@/lib/auth";
import { PROVIDERS } from "@/lib/catalog";
import { isProviderConfigured } from "@/lib/provider-probe";

export const dynamic = "force-dynamic";

const ALLOWED_TABS = new Set<SettingsTab>([
  "account",
  "api-keys",
  "wallet",
  "preferences",
  "security",
  "mcp",
]);

export default async function SettingsSubPage({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const tab = slug[0] as SettingsTab;
  if (!ALLOWED_TABS.has(tab)) {
    notFound();
  }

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
      activeTab={tab}
      user={user}
      providerKeyStates={providerKeyStates}
      isAuthenticated={Boolean(sessionUser)}
    />
  );
}
