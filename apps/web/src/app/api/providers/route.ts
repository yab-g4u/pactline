import { getProviderViews } from "@/lib/provider-view";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const refresh = new URL(request.url).searchParams.get("refresh") === "1";
  const { checkedAt, providers } = await getProviderViews(refresh);
  return Response.json(
    { checkedAt, providers },
    { headers: { "cache-control": "no-store" } },
  );
}
