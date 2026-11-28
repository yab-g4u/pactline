import type { ProviderView } from "./catalog";
import { getProviderSnapshots } from "./provider-probe";

export async function getProviderViews(refresh = false): Promise<{
  checkedAt: string;
  providers: ProviderView[];
}> {
  const { checkedAt, snapshots } = await getProviderSnapshots(refresh);
  return {
    checkedAt,
    providers: snapshots.map(({ provider, probe }) => ({
      ...provider,
      kind: "cloud",
      authEnvKey: provider.envKey,
      probe: {
        ...probe,
        history:
          probe.history ??
          (probe.checkedAt
            ? [
                {
                  checkedAt: probe.checkedAt,
                  latencyMs: probe.latencyMs,
                  status: probe.status,
                },
              ]
            : []),
      },
    })),
  };
}

export async function getProviderView(providerId: string): Promise<ProviderView | null> {
  const { providers } = await getProviderViews();
  return providers.find((provider) => provider.id === providerId) ?? null;
}
