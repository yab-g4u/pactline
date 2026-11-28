import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function LegacyPlaygroundRedirectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  if (typeof params.provider === "string" && params.provider) {
    query.set("provider", params.provider);
  }
  if (typeof params.model === "string" && params.model) {
    query.set("model", params.model);
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  redirect(`/app/gateway/playground${suffix}`);
}
