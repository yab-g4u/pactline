import { Playground } from "@/components/playground";
import { getProviderViews } from "@/lib/provider-view";

export const dynamic = "force-dynamic";

export default async function PlaygroundPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { checkedAt, providers } = await getProviderViews();

  const requestedProvider =
    typeof params.provider === "string" ? params.provider : null;
  const requestedModel = typeof params.model === "string" ? params.model : null;

  const provider =
    providers.find((item) => item.id === requestedProvider) ??
    providers.find((item) => item.keyless) ??
    providers[0];

  const model =
    provider?.models.find((item) => item.id === requestedModel) ?? provider?.models[0];

  return (
    <Playground
      providers={providers}
      checkedAt={checkedAt}
      initialProviderId={provider?.id ?? "pollinations"}
      initialModelId={model?.id ?? ""}
    />
  );
}
