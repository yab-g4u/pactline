import { getProviderSnapshots } from "@/lib/provider-probe";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const refresh = new URL(request.url).searchParams.get("refresh") === "1";
  const { checkedAt, snapshots } = await getProviderSnapshots(refresh);
  return Response.json(
    {
      checkedAt,
      providers: snapshots.map(({ provider, probe }) => ({
        id: provider.id,
        name: provider.name,
        description: provider.description,
        models: provider.models,
        keyless: provider.keyless,
        pricingSourceUrl: provider.pricingSourceUrl,
        docsUrl: provider.docsUrl,
        probe,
      })),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
